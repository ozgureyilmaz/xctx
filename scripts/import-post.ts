import { parseArgs } from 'node:util';
import { localDataDirectory } from '../src/config.js';
import { readBoundedText, manualRecordPath, manualStoreLimit, writeJson } from '../src/local.js';
import { manualPostInputSchema, normalizeManualPost } from '../src/posts.js';

async function main() {
  const { values } = parseArgs({
    options: {
      file: { type: 'string' },
      url: { type: 'string' },
      text: { type: 'string' },
    },
  });
  if ((!values.file && (!values.url || !values.text)) || (values.file && (values.url || values.text))) {
    throw new Error('Usage: import:post -- --url URL --text TEXT or --file POST.json');
  }
  const raw = values.file ? await readBoundedText(values.file, manualStoreLimit) : undefined;
  if (values.file && raw === undefined) throw new Error('Post import file is missing.');
  const input = manualPostInputSchema.parse(raw === undefined ? values : JSON.parse(raw));
  const post = normalizeManualPost(input);
  await writeJson(manualRecordPath(localDataDirectory(), post.id), post, manualStoreLimit);
  console.log(JSON.stringify({ ok: true, id: post.id, canonicalUrl: post.canonicalUrl, provenance: post.provenance }));
}

main().catch(() => {
  console.error('Import failed. Supply a valid X post URL and text, or a valid post JSON file.');
  process.exitCode = 1;
});
