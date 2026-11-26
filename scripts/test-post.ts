import { localDataDirectory } from '../src/config.js';
import { failure } from '../src/errors.js';
import { createLocalRepository } from '../src/local.js';
import { createToolHandlers } from '../src/tools.js';

async function main() {
  const [url, ...extra] = process.argv.slice(2);
  if (!url || extra.length) {
    console.error('Usage: test:post -- URL');
    process.exitCode = 1;
    return;
  }
  const repository = createLocalRepository(localDataDirectory());
  const result = await createToolHandlers(repository, 'stdio').get_post({ url });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(JSON.stringify(failure(error)));
  process.exitCode = 1;
});
