import { constants } from "node:fs";
import { lstat, open, readdir, realpath } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import type { Readable } from "node:stream";
import * as yauzl from "yauzl";
import {
  parseArchive,
  type ArchiveParseReport,
} from "./archive.js";

const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 10_000;
const MAX_UNCOMPRESSED_BYTES = 500 * 1024 * 1024;
const MAX_TWEET_FILE_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_TWEET_BYTES = 150 * 1024 * 1024;
const MAX_DIRECTORY_DEPTH = 12;

interface CandidateFile {
  path: string;
  size: number;
}

function isCandidateName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    /^tweets(?:[._-](?:part)?\d+)?\.(?:js|json)$/.test(lower) ||
    lower === "posts.json" ||
    lower === "archive.json"
  );
}

function isExcludedArchiveName(name: string): boolean {
  return /^(?:direct[-_.]?messages?|messages?|dm[-_.].*|contacts?|phone[-_.]?numbers?|advertising[-_.].*|ads?|sessions?)(?:[-_.].*)?\.(?:js|json)$/i.test(
    name,
  );
}

function assertContained(root: string, path: string): void {
  const rel = relative(root, path);
  if (rel === ".." || rel.startsWith(`..${sep}`) || resolve(path) === root) {
    throw new Error("Archive path is outside the selected directory");
  }
}

async function findDirectoryCandidates(root: string): Promise<CandidateFile[]> {
  const candidates: CandidateFile[] = [];
  let inspected = 0;

  async function visit(directory: string, depth: number): Promise<void> {
    if (depth > MAX_DIRECTORY_DEPTH) {
      throw new Error("Archive directory nesting limit exceeded");
    }
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      throw new Error("Unable to read archive directory");
    }
    for (const entry of entries) {
      inspected += 1;
      if (inspected > MAX_ARCHIVE_ENTRIES) {
        throw new Error("Archive directory contains too many entries");
      }
      if (entry.isSymbolicLink()) continue;
      const child = join(directory, entry.name);
      assertContained(root, child);

      if (entry.isDirectory()) {
        await visit(child, depth + 1);
      } else if (entry.isFile() && isCandidateName(entry.name)) {
        let info;
        try {
          info = await lstat(child);
        } catch {
          throw new Error("Unable to inspect archive file");
        }
        if (!info.isFile() || info.isSymbolicLink()) continue;
        if (info.size > MAX_TWEET_FILE_BYTES) {
          throw new Error("Archive tweet file exceeds the size limit");
        }
        candidates.push({ path: child, size: info.size });
      }
    }
  }

  await visit(root, 0);
  return candidates.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

async function readCandidate(file: CandidateFile): Promise<string> {
  if (file.size > MAX_TWEET_FILE_BYTES) {
    throw new Error("Archive tweet file exceeds the size limit");
  }
  let handle;
  try {
    handle = await open(
      file.path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
  } catch {
    throw new Error("Unable to read archive tweet file");
  }

  const chunks: Buffer[] = [];
  let length = 0;
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new Error("Archive tweet input is not a regular file");
    if (info.size > MAX_TWEET_FILE_BYTES) {
      throw new Error("Archive tweet file exceeds the size limit");
    }
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += buffer.byteLength;
      if (length > MAX_TWEET_FILE_BYTES) {
        throw new Error("Archive tweet file exceeds the size limit");
      }
      chunks.push(buffer);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      [
        "Archive tweet input is not a regular file",
        "Archive tweet file exceeds the size limit",
      ].includes(error.message)
    ) {
      throw error;
    }
    throw new Error("Unable to read archive tweet file");
  } finally {
    await handle.close();
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, length));
  } catch {
    throw new Error("Archive tweet file is not valid UTF-8");
  }
}

function validateZipPath(name: string): { directory: boolean; safeName: string } {
  if (
    !name ||
    name.includes("\0") ||
    name.includes("\\") ||
    name.startsWith("/") ||
    /^[A-Za-z]:/.test(name)
  ) {
    throw new Error("ZIP archive contains an unsafe entry path");
  }
  const directory = name.endsWith("/");
  const segments = name.split("/");
  if (
    segments.some((segment) => segment === ".." || segment === ".") ||
    segments.slice(0, directory ? -1 : undefined).some((segment) => !segment)
  ) {
    throw new Error("ZIP archive contains an unsafe entry path");
  }
  const safeName = segments.filter(Boolean).join("/");
  if (!safeName) throw new Error("ZIP archive contains an unsafe entry path");
  return { directory, safeName };
}

function openReadStream(
  zipFile: yauzl.ZipFile,
  entry: yauzl.Entry,
): Promise<Readable> {
  return new Promise((resolveStream, reject) => {
    zipFile.openReadStream(entry, (error, stream) => {
      if (error || !stream) {
        reject(new Error("Unable to read ZIP archive entry"));
        return;
      }
      resolveStream(stream);
    });
  });
}

async function readZipEntry(
  zipFile: yauzl.ZipFile,
  entry: yauzl.Entry,
  actualReadBytes: { value: number },
): Promise<string> {
  const stream = await openReadStream(zipFile, entry);
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of stream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.byteLength;
      actualReadBytes.value += buffer.byteLength;
      if (
        size > MAX_TWEET_FILE_BYTES ||
        actualReadBytes.value > MAX_TOTAL_TWEET_BYTES
      ) {
        stream.destroy();
        throw new Error("ZIP tweet data exceeds the size limit");
      }
      chunks.push(buffer);
    }
  } catch (error) {
    if (error instanceof Error && error.message === "ZIP tweet data exceeds the size limit") {
      throw error;
    }
    throw new Error("Unable to decompress ZIP archive entry");
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new Error("ZIP tweet file is not valid UTF-8");
  }
}

async function readZip(path: string): Promise<string[]> {
  const zipFile = await new Promise<yauzl.ZipFile>((resolveZip, reject) => {
    yauzl.open(
      path,
      {
        lazyEntries: true,
        autoClose: true,
        validateEntrySizes: true,
        decodeStrings: true,
      },
      (error, zip) => {
        if (error || !zip) {
          reject(new Error("Unable to open ZIP archive"));
          return;
        }
        resolveZip(zip);
      },
    );
  });

  return new Promise<string[]>((resolveTexts, reject) => {
    const texts: string[] = [];
    const actualReadBytes = { value: 0 };
    let entryCount = 0;
    let uncompressedBytes = 0;
    let candidateBytes = 0;
    let settled = false;

    const fail = (error: Error): void => {
      if (settled) return;
      settled = true;
      try {
        zipFile.close();
      } catch {
        // The archive may already have closed after a stream error.
      }
      reject(error);
    };

    zipFile.on("error", (error: Error) => {
      const message = error.message;
      if (/^(?:invalid relative path|absolute path|invalid characters in fileName):/i.test(message)) {
        fail(new Error("ZIP archive contains an unsafe entry path"));
      } else if (/encryption is not supported/i.test(message)) {
        fail(new Error("Encrypted ZIP archives are not supported"));
      } else {
        fail(new Error("Unable to read ZIP archive"));
      }
    });
    zipFile.on("end", () => {
      if (settled) return;
      settled = true;
      resolveTexts(texts);
    });
    zipFile.on("entry", (entry: yauzl.Entry) => {
      void (async () => {
        entryCount += 1;
        if (entryCount > MAX_ARCHIVE_ENTRIES) {
          throw new Error("ZIP archive contains too many entries");
        }
        const { directory, safeName } = validateZipPath(entry.fileName);
        if (entry.generalPurposeBitFlag & 0x1) {
          throw new Error("Encrypted ZIP archives are not supported");
        }

        const unixMode = (entry.externalFileAttributes >>> 16) & 0xffff;
        if ((unixMode & 0o170000) === 0o120000) {
          throw new Error("ZIP archive contains a symbolic link");
        }

        const compressedSize = entry.compressedSize;
        const uncompressedSize = entry.uncompressedSize;
        if (
          !Number.isSafeInteger(compressedSize) ||
          !Number.isSafeInteger(uncompressedSize) ||
          compressedSize < 0 ||
          uncompressedSize < 0
        ) {
          throw new Error("ZIP archive contains an invalid entry size");
        }
        uncompressedBytes += uncompressedSize;
        if (uncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
          throw new Error("ZIP archive exceeds the decompressed size limit");
        }
        if (!directory && isCandidateName(basename(safeName))) {
          if (uncompressedSize > MAX_TWEET_FILE_BYTES) {
            throw new Error("ZIP tweet file exceeds the size limit");
          }
          candidateBytes += uncompressedSize;
          if (candidateBytes > MAX_TOTAL_TWEET_BYTES) {
            throw new Error("ZIP tweet data exceeds the size limit");
          }
          texts.push(await readZipEntry(zipFile, entry, actualReadBytes));
        }
      })()
        .then(() => {
          if (!settled) zipFile.readEntry();
        })
        .catch((error: unknown) => {
          fail(error instanceof Error ? error : new Error("Unable to read ZIP archive"));
        });
    });

    zipFile.readEntry();
  });
}

function combineReports(reports: ArchiveParseReport[]): ArchiveParseReport {
  const records: ArchiveParseReport["records"] = [];
  const seen = new Set<string>();
  let rejected = 0;
  let duplicates = 0;
  for (const report of reports) {
    rejected += report.rejected;
    duplicates += report.duplicates;
    for (const record of report.records) {
      if (seen.has(record.id)) {
        duplicates += 1;
        continue;
      }
      seen.add(record.id);
      records.push(record);
    }
  }
  return { records, rejected, duplicates };
}

function parseTexts(texts: string[]): ArchiveParseReport {
  if (texts.length === 0) {
    throw new Error("Archive input contains no supported tweet files");
  }
  const reports: ArchiveParseReport[] = [];
  let invalidFiles = 0;
  for (const text of texts) {
    try {
      reports.push(parseArchive(text));
    } catch {
      invalidFiles += 1;
    }
  }
  if (reports.length === 0) {
    throw new Error("Archive input contains no valid JSON tweet data");
  }
  const report = combineReports(reports);
  report.rejected += invalidFiles;
  return report;
}

/** Read an archive ZIP, an extracted archive directory, or a JSON/tweets.js file.
 * Only tweet/post files are read; unrelated archive data is ignored. */
export async function readArchiveInput(path: string): Promise<ArchiveParseReport> {
  if (typeof path !== "string" || path.trim() === "") {
    throw new Error("Archive path is required");
  }

  let info;
  try {
    info = await lstat(path);
  } catch {
    throw new Error("Archive input could not be accessed");
  }

  if (info.isDirectory()) {
    let root: string;
    try {
      root = await realpath(path);
    } catch {
      throw new Error("Archive directory could not be accessed");
    }
    const candidates = await findDirectoryCandidates(root);
    const total = candidates.reduce((sum, file) => sum + file.size, 0);
    if (total > MAX_TOTAL_TWEET_BYTES) {
      throw new Error("Archive tweet data exceeds the size limit");
    }
    const texts: string[] = [];
    for (const candidate of candidates) texts.push(await readCandidate(candidate));
    return parseTexts(texts);
  }

  if (!info.isFile()) throw new Error("Archive input must be a file or directory");
  if (isExcludedArchiveName(basename(path))) {
    throw new Error("Direct messages and unrelated archive data are not supported");
  }
  if (info.size > MAX_ARCHIVE_BYTES) {
    throw new Error("Archive input exceeds the compressed size limit");
  }

  let head: Buffer;
  try {
    const handle = await open(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      head = Buffer.alloc(4);
      await handle.read(head, 0, 4, 0);
    } finally {
      await handle.close();
    }
  } catch {
    throw new Error("Archive input could not be inspected");
  }

  if (head[0] === 0x50 && head[1] === 0x4b) {
    return parseTexts(await readZip(path));
  }

  const text = await readCandidate({ path, size: info.size });
  return parseArchive(text);
}
