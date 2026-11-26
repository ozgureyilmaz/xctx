import { join } from 'node:path';
import { localDataDirectory } from '../src/config.js';
import { readArchiveInput } from '../src/context/import-archive.js';
import { archiveStoreLimit, writeJson } from '../src/local.js';

async function main() {
  const [path, ...extra] = process.argv.slice(2);
  if (!path || extra.length) throw new Error('Usage: import:archive -- PATH');
  const directory = localDataDirectory();
  const { records, rejected, duplicates } = await readArchiveInput(path);
  if (records.length === 0 && rejected > 0) throw new Error('The archive contains no valid post records.');
  await writeJson(join(directory, 'archive.json'), records, archiveStoreLimit);
  console.log(JSON.stringify({ ok: true, records: records.length, rejected, duplicates }));
}

main().catch(() => {
  console.error('Archive import failed. Check that the file or directory is readable and matches a supported export format.');
  process.exitCode = 1;
});
