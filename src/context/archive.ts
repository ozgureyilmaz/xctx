import { z } from "zod";
import { postIdPattern } from "../url.js";

/** A deliberately small projection of an X archive record. Personal account
 * metadata and unrelated archive fields are never copied into this shape. */
export const archiveRecordSchema = z
  .object({
    id: z.string().regex(postIdPattern),
    text: z.string().min(1).max(100_000),
    createdAt: z.string().max(128).nullable(),
    kind: z.enum(["post", "reply", "repost"]),
    sourceUrl: z
      .string()
      .url()
      .optional(),
  })
  .strict()
  .superRefine((record, context) => {
    if (record.sourceUrl && record.sourceUrl !== archivePostUrl(record.id)) {
      context.addIssue({
        code: "custom",
        path: ["sourceUrl"],
        message: "Archive source URL must match the post ID",
      });
    }
  });

export type ArchiveRecord = z.infer<typeof archiveRecordSchema>;

export interface ArchiveParseReport {
  records: ArchiveRecord[];
  rejected: number;
  duplicates: number;
}

const archivePostUrl = (id: string): string =>
  `https://x.com/i/web/status/${id}`;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function archivePayload(text: string): unknown {
  const source = text.trim();
  if (!source) throw new Error("Archive input is empty");

  try {
    return JSON.parse(source) as unknown;
  } catch {
    // X exports use a JavaScript assignment around otherwise valid JSON. Only
    // the JSON payload is parsed; imported JavaScript is never evaluated.
  }

  const assignment = source.match(
    /^(?:window\.)?YTD\.tweets(?:\.part\d+)?\s*=\s*([\s\S]*?)\s*;?\s*$/,
  );
  if (!assignment) {
    throw new Error("Archive input must be JSON or a tweets.js assignment");
  }

  try {
    return JSON.parse(assignment[1]!) as unknown;
  } catch {
    throw new Error("tweets.js assignment contains invalid JSON");
  }
}

function recordArray(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isObject(payload)) {
    throw new Error("Archive JSON must contain an array of posts");
  }

  for (const key of ["tweets", "posts", "data", "records"]) {
    if (Array.isArray(payload[key])) return payload[key] as unknown[];
  }
  throw new Error("Archive JSON must contain an array of posts");
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function parseId(value: unknown): string | undefined {
  // X snowflake IDs must remain decimal strings from the archive source.
  return typeof value === "string" ? value : undefined;
}

function normalizeRecord(input: unknown): ArchiveRecord | undefined {
  if (!isObject(input)) return undefined;
  const candidate = isObject(input.tweet)
    ? input.tweet
    : isObject(input.post)
      ? input.post
      : input;

  const id = parseId(candidate.id_str ?? candidate.id ?? candidate.postId);
  const text = nonEmptyString(
    candidate.full_text ?? candidate.text ?? candidate.content,
  );
  if (!id || text === undefined || text.trim().length === 0) return undefined;

  const rawDate =
    candidate.created_at ?? candidate.createdAt ?? candidate.timestamp;
  const createdAt =
    typeof rawDate === "string"
      ? rawDate
      : typeof rawDate === "number" && Number.isFinite(rawDate)
        ? String(rawDate)
        : null;

  const explicitKind =
    typeof candidate.kind === "string"
      ? candidate.kind.toLowerCase()
      : typeof candidate.type === "string"
        ? candidate.type.toLowerCase()
        : "";
  let kind: ArchiveRecord["kind"] = "post";
  if (["repost", "retweet", "retweeted"].includes(explicitKind)) {
    kind = "repost";
  } else if (explicitKind === "reply") {
    kind = "reply";
  } else if (
    candidate.retweeted_status !== undefined ||
    candidate.is_retweet === true ||
    candidate.retweeted === true ||
    /^RT\s+@/i.test(text)
  ) {
    kind = "repost";
  } else if (
    candidate.in_reply_to_status_id !== undefined &&
    candidate.in_reply_to_status_id !== null &&
    candidate.in_reply_to_status_id !== ""
  ) {
    kind = "reply";
  }

  const parsed = archiveRecordSchema.safeParse({
    id,
    text,
    createdAt,
    kind,
    sourceUrl: archivePostUrl(id),
  });
  return parsed.success ? parsed.data : undefined;
}

/** Parse JSON, normalized JSON, or an X tweets.js JSON assignment. */
export function parseArchive(text: string): ArchiveParseReport {
  if (typeof text !== "string") {
    throw new Error("Archive input must be text");
  }

  const items = recordArray(archivePayload(text));
  const records: ArchiveRecord[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  let duplicates = 0;

  for (const item of items) {
    const record = normalizeRecord(item);
    if (!record) {
      rejected += 1;
      continue;
    }
    if (seen.has(record.id)) {
      duplicates += 1;
      continue;
    }
    seen.add(record.id);
    records.push(record);
  }

  return { records, rejected, duplicates };
}

function searchTokens(value: string): string[] {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Search locally with deterministic lexical scoring and ID tie-breaking. */
export function searchArchive(
  records: ArchiveRecord[],
  query: string,
  limit: number,
): { results: ArchiveRecord[]; totalMatches: number } {
  if (!Number.isInteger(limit) || limit < 0) {
    throw new Error("Search limit must be a non-negative integer");
  }
  const terms = [...new Set(searchTokens(query))];
  if (terms.length === 0) return { results: [], totalMatches: 0 };

  const ranked = records.flatMap((record) => {
    const body = record.text.normalize("NFKC").toLowerCase();
    const bodyTokens = searchTokens(body);
    const frequencies = new Map<string, number>();
    for (const token of bodyTokens) {
      frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    }
    const matchedTerms = terms.filter((term) => frequencies.has(term));
    if (matchedTerms.length === 0) return [];

    const allTermsMatch = matchedTerms.length === terms.length;
    const phraseMatch = body.includes(query.normalize("NFKC").toLowerCase().trim());
    const frequencyScore = matchedTerms.reduce(
      (sum, term) => sum + Math.min(frequencies.get(term) ?? 0, 4),
      0,
    );
    const score =
      (phraseMatch ? 100 : 0) +
      (allTermsMatch ? 20 : 0) +
      matchedTerms.length * 5 +
      frequencyScore;

    return [{ record, score }];
  });

  ranked.sort(
    (left, right) =>
      right.score - left.score ||
      (left.record.id < right.record.id ? -1 : left.record.id > right.record.id ? 1 : 0),
  );
  return {
    results: ranked.slice(0, limit).map(({ record }) => record),
    totalMatches: ranked.length,
  };
}
