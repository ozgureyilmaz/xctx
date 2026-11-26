import type { ArchiveRecord } from './context/archive.js';
import type { StyleProfile } from './context/style.js';
import type { NormalizedPost } from './posts.js';

export interface ContextRepository {
  getPost(id: string): Promise<NormalizedPost | undefined>;
  getStyle(): Promise<StyleProfile | undefined>;
  getArchive(): Promise<ArchiveRecord[] | undefined>;
}
