import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  archiveRecordSchema,
  parseArchive,
  searchArchive,
} from "../src/context/archive.js";
import { readArchiveInput } from "../src/context/import-archive.js";
import { parseStyle, styleProfileSchema } from "../src/context/style.js";

function crc32(input: Buffer): number {
  let crc = 0xffff_ffff;
  for (const byte of input) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb8_8320 : 0);
    }
  }
  return (crc ^ 0xffff_ffff) >>> 0;
}

function storedZip(entries: Array<{ name: string; text: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const item of entries) {
    const name = Buffer.from(item.name, "utf8");
    const data = Buffer.from(item.text, "utf8");
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.byteLength, 18);
    local.writeUInt32LE(data.byteLength, 22);
    local.writeUInt16LE(name.byteLength, 26);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.byteLength, 20);
    central.writeUInt32LE(data.byteLength, 24);
    central.writeUInt16LE(name.byteLength, 28);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.byteLength + name.byteLength + data.byteLength;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.byteLength, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

test("parses tweets.js JSON assignments, preserves text and dates, and deduplicates IDs", () => {
  const source = `window.YTD.tweets.part0 = ${JSON.stringify([
    {
      tweet: {
        id_str: "1900000000000000001",
        full_text: "  Keep this original text.  ",
        created_at: "Wed Jan 01 10:12:00 +0000 2025",
      },
    },
    {
      tweet: {
        id_str: "1900000000000000002",
        full_text: "a reply",
        in_reply_to_status_id: "1900000000000000001",
      },
    },
    {
      tweet: {
        id_str: "1900000000000000003",
        full_text: "RT @fixture: a repost",
      },
    },
    {
      tweet: { id_str: "1900000000000000001", full_text: "duplicate ID" },
    },
    { tweet: { id_str: "1900000000000000004", full_text: "   " } },
    { tweet: { id_str: 1900000000000000005, full_text: "numeric ID rejected" } },
    { tweet: { id_str: "1900000000000000006" } },
  ])};`;

  const report = parseArchive(source);
  assert.equal(report.records.length, 3);
  assert.equal(report.records[0]?.id, "1900000000000000001");
  assert.equal(report.records[0]?.text, "  Keep this original text.  ");
  assert.equal(report.records[0]?.createdAt, "Wed Jan 01 10:12:00 +0000 2025");
  assert.equal(report.records[1]?.kind, "reply");
  assert.equal(report.records[2]?.kind, "repost");
  assert.equal(
    report.records[0]?.sourceUrl,
    "https://x.com/i/web/status/1900000000000000001",
  );
  assert.equal(report.duplicates, 1);
  assert.equal(report.rejected, 3);
  assert.deepEqual(archiveRecordSchema.parse(report.records[0]), report.records[0]);
});

test("accepts normalized JSON containers and rejects malformed or unsafe IDs", () => {
  const report = parseArchive(
    JSON.stringify({
      posts: [
        { id: "123", text: "normalized post", createdAt: null, kind: "post" },
        { id: "0", text: "invalid zero ID" },
        { id: "124", text: "\n\t " },
      ],
    }),
  );
  assert.deepEqual(report.records.map(({ id }) => id), ["123"]);
  assert.equal(report.rejected, 2);
  assert.throws(() => parseArchive("globalThis.__archiveExecuted = true"), /JSON or a tweets\.js assignment/u);
  assert.equal((globalThis as typeof globalThis & { __archiveExecuted?: boolean }).__archiveExecuted, undefined);
  assert.throws(() => parseArchive("window.YTD.tweets.part0 = ["), /invalid JSON/u);
  assert.deepEqual(parseArchive("[]"), { records: [], rejected: 0, duplicates: 0 });
});

test("search ranks lexical matches deterministically and enforces result limits", () => {
  const { records } = parseArchive(
    JSON.stringify([
      { id: "300", text: "agent systems and harness", kind: "post" },
      { id: "200", text: "agent harness", kind: "post" },
      { id: "100", text: "agent harness harness", kind: "post" },
      { id: "400", text: "different topic", kind: "post" },
    ]),
  );
  const full = searchArchive(records, "agent harness", 5);
  assert.deepEqual(full.results.map(({ id }) => id), ["100", "200", "300"]);
  assert.equal(full.totalMatches, 3);
  assert.deepEqual(searchArchive(records, "agent harness", 1).results.map(({ id }) => id), ["100"]);
  assert.equal(searchArchive(records, "agent harness", 0).totalMatches, 3);
  assert.deepEqual(searchArchive(records, " ", 5), { results: [], totalMatches: 0 });
  assert.throws(() => searchArchive(records, "agent", -1), /non-negative integer/u);
});

test("parses editable style Markdown, synthetic and user-provided examples, and JSON preferences", () => {
  const profile = parseStyle(
    `styleVersion: 2\n\n# Voice\n\n## Writing rules\n- Keep lowercase.\n- Be precise.\n\n## Synthetic examples\n\n\`\`\`text\nsynthetic sample\n\`\`\`\n\n## My examples\n\n\`\`\`text\nmy supplied line\n\`\`\``,
    { language: "tr", lowercase: false, customPreference: "kept" },
  );
  assert.equal(profile.styleVersion, "2");
  assert.deepEqual(profile.rules, ["Keep lowercase.", "Be precise."]);
  assert.equal(profile.preferences.language, "tr");
  assert.equal(profile.preferences.lowercase, false);
  assert.equal(profile.preferences.customPreference, "kept");
  assert.deepEqual(profile.examples, [
    { text: "synthetic sample", source: "synthetic" },
    { text: "my supplied line", source: "user_provided" },
  ]);
  assert.deepEqual(styleProfileSchema.parse(profile), profile);
  assert.deepEqual(parseStyle("# Rules\n\n- keep it direct").rules, ["keep it direct"]);
  assert.deepEqual(parseStyle("# Guidelines\n\n- preserve context").rules, ["preserve context"]);
  assert.throws(() => parseStyle("", { language: "unknown" }), /Invalid style preferences/u);
});

test("provides safe default style context when no custom profile text exists", () => {
  const profile = parseStyle("");
  assert.equal(profile.source, "default");
  assert.equal(profile.styleVersion, "1");
  assert.ok(profile.rules.length > 0);
  assert.ok(profile.examples.every(({ source }) => source === "synthetic"));
  assert.equal(profile.preferences.lowercase, true);
});

test("reads an X archive ZIP and extracted directory while ignoring unrelated files", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "xctx-archive-test-"));
  t.after(async () => rm(directory, { recursive: true, force: true }));

  const tweets = `window.YTD.tweets.part0 = ${JSON.stringify([
    { tweet: { id_str: "501", full_text: "synthetic ZIP fixture" } },
  ])};`;
  const zipPath = join(directory, "fixture.zip");
  await writeFile(zipPath, storedZip([{ name: "data/tweets.js", text: tweets }]));
  const fromZip = await readArchiveInput(zipPath);
  assert.deepEqual(fromZip.records.map(({ id }) => id), ["501"]);

  const extracted = join(directory, "extracted");
  await mkdir(join(extracted, "data"), { recursive: true });
  await writeFile(join(extracted, "data", "tweets.js"), tweets);
  await writeFile(join(extracted, "data", "direct-messages.js"), "not imported");
  const fromDirectory = await readArchiveInput(extracted);
  assert.deepEqual(fromDirectory.records.map(({ id }) => id), ["501"]);
});

test("rejects ZIP traversal entries and malformed direct archive files", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "xctx-archive-safety-"));
  t.after(async () => rm(directory, { recursive: true, force: true }));

  const traversalPath = join(directory, "traversal.zip");
  await writeFile(
    traversalPath,
    storedZip([{ name: "../tweets.json", text: "[]" }]),
  );
  await assert.rejects(readArchiveInput(traversalPath), /unsafe entry path/u);

  const badPath = join(directory, "bad.json");
  await writeFile(badPath, "not an archive");
  await assert.rejects(readArchiveInput(badPath), /JSON or a tweets\.js assignment/u);
  const messagesPath = join(directory, "direct-messages.json");
  await writeFile(messagesPath, JSON.stringify([{ id: "601", text: "private message" }]));
  await assert.rejects(readArchiveInput(messagesPath), /Direct messages/u);
  await assert.rejects(readArchiveInput(join(directory, "missing.zip")), /could not be accessed/u);
});
