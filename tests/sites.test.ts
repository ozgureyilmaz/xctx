import assert from 'node:assert/strict';
import test from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import worker from '../deployment/sites/worker.js';
import type { R2BucketLike } from '../deployment/sites/repository.js';

class MemoryBucket implements R2BucketLike {
  readonly objects = new Map<string, string>();

  async get(key: string) {
    const value = this.objects.get(key);
    return value === undefined ? null : { text: async () => value };
  }

  async head(key: string) {
    return this.objects.has(key) ? { key } : null;
  }

  async put(key: string, value: string) {
    this.objects.set(key, value);
  }

  async list({ prefix = '', cursor, limit = 1000 }: { prefix?: string; cursor?: string; limit?: number } = {}) {
    const all = [...this.objects.keys()].filter((key) => key.startsWith(prefix)).sort();
    const remaining = cursor ? all.filter((key) => key > cursor) : all;
    const objects = remaining.slice(0, limit).map((key) => ({ key }));
    const truncated = remaining.length > objects.length;
    return { objects, truncated, ...(truncated && objects.length > 0 ? { cursor: objects.at(-1)!.key } : {}) };
  }

  async delete(keys: string | string[]) {
    for (const key of Array.isArray(keys) ? keys : [keys]) this.objects.delete(key);
  }
}

function request(path: string, method = 'GET', identity = 'owner-1', body?: unknown, origin = 'https://xctx.test') {
  const headers = new Headers({ 'oai-authenticated-user-id': identity });
  if (body !== undefined) {
    headers.set('content-type', 'application/json');
    if (method !== 'GET') headers.set('origin', origin);
  }
  return new Request(`https://xctx.test${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

function createSiteClient(bucket: MemoryBucket, modern: boolean) {
  const transport = new StreamableHTTPClientTransport(new URL('https://xctx.test/mcp'), {
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set('oai-authenticated-user-id', 'owner-1');
      return worker.fetch(new Request(input, { ...init, headers }), { BUCKET: bucket });
    },
  });
  const client = new Client(
    { name: 'xctx-sites-test', version: '1.0.0' },
    modern ? { versionNegotiation: { mode: 'auto' } } : {},
  );
  return { client, transport };
}

test('private admin and MCP routes require Site identity', async () => {
  const bucket = new MemoryBucket();
  const anonymousPage = await worker.fetch(new Request('https://xctx.test/'), { BUCKET: bucket });
  assert.equal(anonymousPage.status, 401);
  assert.match(await anonymousPage.text(), /Sign in with ChatGPT/);

  const anonymousApi = await worker.fetch(new Request('https://xctx.test/api/admin/state'), { BUCKET: bucket });
  assert.equal(anonymousApi.status, 401);
  const anonymousMcp = await worker.fetch(new Request('https://xctx.test/mcp', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'server/discover' }),
  }), { BUCKET: bucket });
  assert.equal(anonymousMcp.status, 401);
});

test('private owner admin UI imports and removes context with same-origin writes', async () => {
  const bucket = new MemoryBucket();
  const page = await worker.fetch(request('/'), { BUCKET: bucket });
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.match(html, /<title>xctx\.<\/title>/);
  assert.match(html, /The context layer for X\./);
  assert.match(html, /Post URL tester/);
  assert.match(html, /Personal writing style/);
  assert.match(html, /Post archive/);
  assert.match(html, /MCP tool inventory/);

  const manual = await worker.fetch(request('/api/admin/import/manual-post', 'POST', 'owner-1', {
    url: 'https://x.com/alice/status/123', text: 'an imported agent post', username: 'alice',
  }), { BUCKET: bucket });
  assert.equal(manual.status, 200, await manual.clone().text());

  const foreignOrigin = await worker.fetch(request('/api/admin/import/manual-post', 'POST', 'owner-1', {
    url: 'https://x.com/alice/status/999', text: 'must not import',
  }, 'https://attacker.test'), { BUCKET: bucket });
  assert.equal(foreignOrigin.status, 403);

  const style = await worker.fetch(request('/api/admin/style', 'PUT', 'owner-1', {
    markdown: '## Writing style rules\n- concise and specific\n\n## Examples\n```\nmaybe the interesting part is what happens around the model\n```',
  }), { BUCKET: bucket });
  assert.equal(style.status, 200, await style.text());

  const archive = await worker.fetch(request('/api/admin/archive', 'PUT', 'owner-1', {
    filename: 'archive.json', text: JSON.stringify({ tweets: [{ id_str: '456', full_text: 'agent harness patterns', created_at: '2026-01-01', kind: 'post' }] }),
  }), { BUCKET: bucket });
  assert.equal(archive.status, 200, await archive.clone().text());
  assert.equal((await archive.json() as { count: number }).count, 1);

  const malformed = await worker.fetch(request('/api/admin/archive', 'PUT', 'owner-1', {
    filename: 'archive.json', text: JSON.stringify({ tweets: [{ id_str: '0', text: '' }] }),
  }), { BUCKET: bucket });
  assert.equal(malformed.status, 400);

  const lookup = await worker.fetch(request('/api/admin/test-post', 'POST', 'owner-1', { url: 'https://x.com/alice/status/123' }), { BUCKET: bucket });
  assert.equal((await lookup.json() as { post: { text: string } }).post.text, 'an imported agent post');

  const isolatedLookup = await worker.fetch(request('/api/admin/test-post', 'POST', 'owner-2', { url: 'https://x.com/alice/status/123' }), { BUCKET: bucket });
  assert.equal(isolatedLookup.status, 404);

  const clear = await worker.fetch(request('/api/admin/data', 'DELETE', 'owner-1', {}), { BUCKET: bucket });
  assert.equal(clear.status, 200);
  assert.equal(bucket.objects.size, 0);
});

test('Sites MCP gateway discovers, lists, and calls the four shared tools using the official modern client', async () => {
  const bucket = new MemoryBucket();
  await worker.fetch(request('/api/admin/import/manual-post', 'POST', 'owner-1', {
    url: 'https://x.com/alice/status/123', text: 'an imported agent post', username: 'alice',
  }), { BUCKET: bucket });
  await worker.fetch(request('/api/admin/style', 'PUT', 'owner-1', { markdown: '## Style rules\n- concise' }), { BUCKET: bucket });
  await worker.fetch(request('/api/admin/archive', 'PUT', 'owner-1', {
    filename: 'archive.json', text: JSON.stringify({ tweets: [{ id_str: '456', full_text: 'agent harness patterns', kind: 'post' }] }),
  }), { BUCKET: bucket });

  const { client, transport } = createSiteClient(bucket, true);
  try {
    await client.connect(transport);
    const listed = await client.listTools();
    assert.deepEqual(listed.tools.map(({ name }) => name).sort(), [
      'get_my_style', 'get_post', 'get_status', 'search_my_posts',
    ]);

    const getPost = await client.callTool({ name: 'get_post', arguments: { url: 'https://x.com/alice/status/123' } });
    const postContent = getPost.structuredContent as { post: { text: string; provenance: { provider: string } } };
    assert.equal(postContent.post.text, 'an imported agent post');
    assert.equal(postContent.post.provenance.provider, 'manual');

    const getStyle = await client.callTool({ name: 'get_my_style', arguments: {} });
    const styleContent = getStyle.structuredContent as { ok: boolean; rules: string[] };
    assert.equal(styleContent.ok, true);
    assert.ok(styleContent.rules.includes('concise'));

    const search = await client.callTool({ name: 'search_my_posts', arguments: { query: 'agent harness', limit: 3 } });
    const searchContent = search.structuredContent as { results: Array<{ id: string }> };
    assert.equal(searchContent.results[0]?.id, '456');

    const status = await client.callTool({ name: 'get_status', arguments: {} });
    const statusContent = status.structuredContent as { runtime: string; zeroCostOnly: boolean };
    assert.equal(statusContent.runtime, 'sites');
    assert.equal(statusContent.zeroCostOnly, true);
  } finally {
    await client.close();
  }
});

test('empty archives can replace context and the gateway supports a standard legacy client', async () => {
  const bucket = new MemoryBucket();
  const importedEmpty = await worker.fetch(request('/api/admin/archive', 'PUT', 'owner-1', { filename: 'archive.json', text: '[]' }), { BUCKET: bucket });
  assert.equal(importedEmpty.status, 200);
  assert.equal((await importedEmpty.json() as { count: number }).count, 0);

  const { client, transport } = createSiteClient(bucket, false);
  try {
    await client.connect(transport);
    const list = await client.listTools();
    assert.equal(list.tools.length, 4);
  } finally {
    await client.close();
  }
});
