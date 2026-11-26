import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const entry = resolve(root, 'deployment/sites/worker.ts');
const output = resolve(root, 'dist/server/index.js');
if (!existsSync(entry)) {
  throw new Error('Run this build from the xctx repository root or a staged Site source checkout.');
}

await mkdir(resolve(root, 'dist/server'), { recursive: true });
await build({
  entryPoints: [entry],
  outfile: output,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  conditions: ['workerd'],
  external: ['cloudflare:workers'],
  sourcemap: false,
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
});

const manifestPath = resolve(root, '.openai/hosting.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (typeof manifest.project_id !== 'string' || manifest.project_id.length === 0) {
    throw new Error('.openai/hosting.json must contain the registered project_id.');
  }
  if (manifest.r2 !== 'BUCKET' || manifest.d1 !== null || !Array.isArray(manifest.capabilities) || !manifest.capabilities.includes('mcp')) {
    throw new Error('.openai/hosting.json must declare r2: "BUCKET", d1: null, and capabilities: ["mcp"].');
  }
  await mkdir(resolve(root, 'dist/.openai'), { recursive: true });
  await copyFile(manifestPath, resolve(root, 'dist/.openai/hosting.json'));
}

console.log(`Built ${output}`);
