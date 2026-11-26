import { z } from 'zod';
import { archiveRecordSchema, type ArchiveRecord } from '../../src/context/archive.js';
import { styleProfileSchema, type StyleProfile } from '../../src/context/style.js';
import { normalizedPostSchema, type NormalizedPost } from '../../src/posts.js';
import type { ContextRepository } from '../../src/repository.js';

export interface R2ObjectBodyLike {
  text(): Promise<string>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<{ key: string } | null>;
  put(key: string, value: string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
    objects: Array<{ key: string }>;
    truncated: boolean;
    cursor?: string;
  }>;
  delete(keys: string | string[]): Promise<unknown>;
}

const jsonMetadata = { httpMetadata: { contentType: 'application/json; charset=utf-8' } };

async function ownerNamespace(userId: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(userId));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `xctx/v1/${hex}/`;
}

function parseStored<T>(text: string, schema: { safeParse(value: unknown): { success: boolean; data?: T } }): T | undefined {
  try {
    const result = schema.safeParse(JSON.parse(text) as unknown);
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

/** Site storage is partitioned by the authenticated, Site-scoped user ID. */
export class SitesContextRepository implements ContextRepository {
  private readonly namespace: Promise<string>;

  constructor(private readonly bucket: R2BucketLike, userId: string) {
    this.namespace = ownerNamespace(userId);
  }

  private async read(key: string): Promise<string | undefined> {
    const object = await this.bucket.get(`${await this.namespace}${key}`);
    return object ? object.text() : undefined;
  }

  async getPost(id: string): Promise<NormalizedPost | undefined> {
    const text = await this.read(`posts/${id}.json`);
    return text === undefined ? undefined : parseStored(text, normalizedPostSchema);
  }

  async getStyle(): Promise<StyleProfile | undefined> {
    const text = await this.read('style/profile.json');
    if (text === undefined) return undefined;
    try {
      const stored: unknown = JSON.parse(text);
      if (typeof stored !== 'object' || stored === null || !('profile' in stored)) return undefined;
      const parsed = styleProfileSchema.safeParse(stored.profile);
      return parsed.success ? parsed.data : undefined;
    } catch {
      return undefined;
    }
  }

  async getArchive(): Promise<ArchiveRecord[] | undefined> {
    const text = await this.read('archive/records.json');
    if (text === undefined) return undefined;
    try {
      const raw: unknown = JSON.parse(text);
      const parsed = z.array(archiveRecordSchema).safeParse(raw);
      return parsed.success ? parsed.data : undefined;
    } catch {
      return undefined;
    }
  }

  async getStyleMarkdown(): Promise<string | undefined> {
    const text = await this.read('style/profile.json');
    if (text === undefined) return undefined;
    try {
      const stored: unknown = JSON.parse(text);
      if (typeof stored !== 'object' || stored === null || !('markdown' in stored)) return undefined;
      return typeof stored.markdown === 'string' ? stored.markdown : undefined;
    } catch {
      return undefined;
    }
  }

  async getStorageStatus(): Promise<{ archiveLoaded: boolean; styleLoaded: boolean }> {
    const prefix = await this.namespace;
    const [archive, style] = await Promise.all([
      this.bucket.head(`${prefix}archive/records.json`),
      this.bucket.head(`${prefix}style/profile.json`),
    ]);
    return {
      archiveLoaded: archive !== null,
      styleLoaded: style !== null,
    };
  }

  async putPost(post: NormalizedPost): Promise<void> {
    const parsed = normalizedPostSchema.parse(post);
    await this.bucket.put(`${await this.namespace}posts/${parsed.id}.json`, JSON.stringify(parsed), jsonMetadata);
  }

  async putStyle(style: StyleProfile, markdown: string): Promise<void> {
    const parsed = styleProfileSchema.parse(style);
    await this.bucket.put(`${await this.namespace}style/profile.json`, JSON.stringify({ profile: parsed, markdown }), jsonMetadata);
  }

  async putArchive(records: ArchiveRecord[]): Promise<void> {
    const parsed = records.map((record) => archiveRecordSchema.parse(record));
    await this.bucket.put(`${await this.namespace}archive/records.json`, JSON.stringify(parsed), jsonMetadata);
  }

  async deleteAll(): Promise<void> {
    const prefix = await this.namespace;
    let cursor: string | undefined;
    do {
      const page = await this.bucket.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
      if (page.objects.length > 0) {
        await this.bucket.delete(page.objects.map(({ key }) => key));
      }
      if (!page.truncated) break;
      if (!page.cursor || page.cursor === cursor) throw new Error('Storage listing did not advance');
      cursor = page.cursor;
    } while (true);
  }
}
