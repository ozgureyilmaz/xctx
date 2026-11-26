import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { archiveRecordSchema } from './context/archive.js';
import { parseStyle } from './context/style.js';
import { normalizedPostSchema } from './posts.js';
import type { ContextRepository } from './repository.js';
import { postIdPattern } from './url.js';

export const archiveStoreLimit = 64 * 1024 * 1024;

export async function readBoundedText(path: string, maxBytes: number): Promise<string | undefined> {
  let file;
  try {
    file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }

  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('Invalid or oversized context file.');
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of file.createReadStream({ autoClose: false })) {
      length += chunk.length;
      if (length > maxBytes) throw new Error('Oversized context file.');
      chunks.push(chunk);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, length));
  } finally {
    await file.close();
  }
}

export async function writeJson(path: string, value: unknown, maxBytes: number) {
  const text = JSON.stringify(value) + '\n';
  if (Buffer.byteLength(text) > maxBytes) throw new Error('The normalized input exceeds the local storage limit.');
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = join(dirname(path), `.${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, text, { mode: 0o600, flag: 'wx', flush: true });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

export const manualStoreLimit = 2 * 1024 * 1024;

export function manualRecordPath(directory: string, id: string) {
  if (!postIdPattern.test(id)) throw new Error('Invalid post ID.');
  return join(directory, 'manual', `${id}.json`);
}

export function createLocalRepository(directory: string): ContextRepository {
  return {
    async getPost(id) {
      const text = await readBoundedText(manualRecordPath(directory, id), manualStoreLimit);
      if (text === undefined) return undefined;
      const post = normalizedPostSchema.parse(JSON.parse(text));
      if (post.id !== id) throw new Error('Stored post does not match its identifier.');
      return post;
    },
    async getStyle() {
      const markdown = await readBoundedText(join(directory, 'style.md'), 256 * 1024);
      if (markdown === undefined) return undefined;
      const preferences = await readBoundedText(join(directory, 'preferences.json'), 64 * 1024);
      return parseStyle(markdown, preferences === undefined ? undefined : JSON.parse(preferences));
    },
    async getArchive() {
      const text = await readBoundedText(join(directory, 'archive.json'), archiveStoreLimit);
      if (text === undefined) return undefined;
      return z.array(archiveRecordSchema).parse(JSON.parse(text));
    },
  };
}
