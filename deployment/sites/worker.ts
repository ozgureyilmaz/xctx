import { createMcpHandler } from '@modelcontextprotocol/server';
import { parseArchive } from '../../src/context/archive.js';
import { parseStyle } from '../../src/context/style.js';
import { createMcpServer } from '../../src/mcp/server.js';
import { createToolHandlers, toolDefinitions } from '../../src/tools.js';
import { providerStatus } from '../../src/providers/router.js';
import { manualPostInputSchema, normalizeManualPost } from '../../src/posts.js';
import { adminPage } from './admin.js';
import { SitesContextRepository, type R2BucketLike } from './repository.js';

interface WorkerEnvironment {
  BUCKET?: R2BucketLike;
}

const responseHeaders = {
  'cache-control': 'private, no-store, max-age=0',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

const pageHeaders = {
  ...responseHeaders,
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
};

class InputError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...responseHeaders, 'content-type': 'application/json; charset=utf-8' },
  });
}

function text(data: string, status = 200, contentType = 'text/plain; charset=utf-8'): Response {
  return new Response(data, { status, headers: { ...responseHeaders, 'content-type': contentType } });
}

function identity(request: Request): string | undefined {
  const userId = request.headers.get('oai-authenticated-user-id')?.trim();
  return userId && userId.length <= 512 ? userId : undefined;
}

function repositoryFor(env: WorkerEnvironment, userId: string): SitesContextRepository | Response {
  if (!env.BUCKET) return json({ error: 'Private storage is unavailable.' }, 503);
  return new SitesContextRepository(env.BUCKET, userId);
}

function sameOriginWrite(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin !== null && origin === new URL(request.url).origin;
}

async function readBodyLimited(request: Request, maxBytes: number): Promise<string> {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new InputError('The submitted file is too large.', 413);
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new InputError('The submitted file is too large.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new InputError('The request must contain valid UTF-8 text.');
  }
}

async function readJsonObject(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') throw new InputError('Send a JSON request body.', 415);
  let value: unknown;
  try {
    value = JSON.parse(await readBodyLimited(request, maxBytes)) as unknown;
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('The request body is not valid JSON.');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InputError('The request body must be a JSON object.');
  }
  return value as Record<string, unknown>;
}

async function mcp(request: Request, env: WorkerEnvironment): Promise<Response> {
  if (request.method !== 'POST') return text('Method not allowed.', 405);
  if (!env.BUCKET) return json({ error: 'Private storage is unavailable.' }, 503);
  const handler = createMcpHandler(({ requestInfo }) => {
    const userId = requestInfo ? identity(requestInfo) : undefined;
    if (!userId) throw new Error('Authenticated Sites identity is required.');
    return createMcpServer(new SitesContextRepository(env.BUCKET!, userId), 'sites');
  }, { legacy: 'stateless', maxRequestBodySize: 64 * 1024 });
  const result = await handler.fetch(request);
  const headers = new Headers(result.headers);
  for (const [key, value] of Object.entries(responseHeaders)) headers.set(key, value);
  return new Response(result.body, { status: result.status, statusText: result.statusText, headers });
}

async function adminApi(request: Request, env: WorkerEnvironment, userId: string, pathname: string): Promise<Response> {
  const repo = repositoryFor(env, userId);
  if (repo instanceof Response) return repo;
  const handlers = createToolHandlers(repo, 'sites');

  if (pathname === '/api/admin/state' && request.method === 'GET') {
    try {
      const [storage, styleMarkdown] = await Promise.all([repo.getStorageStatus(), repo.getStyleMarkdown()]);
      return json({
        providers: providerStatus,
        tools: Object.entries(toolDefinitions).map(([name, definition]) => ({ name, description: definition.description })),
        summary: `Manual post lookup · ${storage.archiveLoaded ? 'archive imported' : 'no archive'} · ${storage.styleLoaded ? 'style configured' : 'no style profile'}`,
        styleMarkdown: styleMarkdown ?? '',
      });
    } catch {
      return json({ error: 'Private storage could not be read.' }, 503);
    }
  }

  if (pathname === '/api/admin/test-post' && request.method === 'POST') {
    if (!sameOriginWrite(request)) return json({ error: 'Request origin was not accepted.' }, 403);
    try {
      const body = await readJsonObject(request, 16 * 1024);
      if (typeof body.url !== 'string' || body.url.length > 2048) throw new InputError('Enter one valid X post URL.');
      const result = await handlers.get_post({ url: body.url });
      if (!result.ok) return json({ error: result.error.message }, 404);
      return json({ post: result.post });
    } catch (error) {
      return json({ error: error instanceof InputError ? error.message : 'The post lookup failed.' }, error instanceof InputError ? error.status : 400);
    }
  }

  if (pathname === '/api/admin/import/manual-post' && request.method === 'POST') {
    if (!sameOriginWrite(request)) return json({ error: 'Request origin was not accepted.' }, 403);
    try {
      const input = manualPostInputSchema.parse(await readJsonObject(request, 48 * 1024));
      const post = normalizeManualPost(input);
      await repo.putPost(post);
      return json({ url: post.canonicalUrl, id: post.id });
    } catch (error) {
      return json({ error: error instanceof InputError ? error.message : 'The post fields are invalid or could not be stored.' }, error instanceof InputError ? error.status : 400);
    }
  }

  if (pathname === '/api/admin/style' && request.method === 'PUT') {
    if (!sameOriginWrite(request)) return json({ error: 'Request origin was not accepted.' }, 403);
    try {
      const body = await readJsonObject(request, 48 * 1024);
      if (typeof body.markdown !== 'string' || body.markdown.length > 40_000) throw new InputError('Style notes must be text no larger than 40 KB.');
      const profile = parseStyle(body.markdown);
      await repo.putStyle(profile, body.markdown);
      return json({ message: 'Style context saved.' });
    } catch (error) {
      return json({ error: error instanceof InputError ? error.message : 'The style context could not be parsed.' }, error instanceof InputError ? error.status : 400);
    }
  }

  if (pathname === '/api/admin/archive' && request.method === 'PUT') {
    if (!sameOriginWrite(request)) return json({ error: 'Request origin was not accepted.' }, 403);
    try {
      const body = await readJsonObject(request, 9 * 1024 * 1024);
      if (typeof body.filename !== 'string' || body.filename.length > 128 || !/\.(json|js|txt)$/iu.test(body.filename)) {
        throw new InputError('Choose a JSON export or an uncompressed tweets.js file.');
      }
      if (typeof body.text !== 'string' || body.text.length > 8 * 1024 * 1024) throw new InputError('Archive text must be no larger than 8 MB.', 413);
      const report = parseArchive(body.text);
      if (report.records.length === 0 && report.rejected > 0) throw new InputError('No valid post records were found in the archive.');
      await repo.putArchive(report.records);
      return json({ count: report.records.length, rejected: report.rejected, duplicates: report.duplicates });
    } catch (error) {
      return json({ error: error instanceof InputError ? error.message : 'The archive could not be parsed.' }, error instanceof InputError ? error.status : 400);
    }
  }

  if (pathname === '/api/admin/data' && request.method === 'DELETE') {
    if (!sameOriginWrite(request)) return json({ error: 'Request origin was not accepted.' }, 403);
    try {
      await repo.deleteAll();
      return json({ message: 'All imported context for this account was removed.' });
    } catch {
      return json({ error: 'Private context could not be removed completely.' }, 503);
    }
  }

  return json({ error: 'Not found.' }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnvironment): Promise<Response> {
    const userId = identity(request);
    const url = new URL(request.url);

    if (url.pathname === '/mcp') {
      if (!userId) return json({ error: 'Authenticated Sites identity is required.' }, 401);
      return mcp(request, env);
    }

    if (!userId) {
      if (url.pathname.startsWith('/api/')) return json({ error: 'Sign in to this private Site to continue.' }, 401);
      return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>xctx.</title><main><h1>xctx.</h1><p>Sign in to this private Site to manage your context.</p><a href="/signin-with-chatgpt?returnTo=%2F" target="_top">Sign in with ChatGPT</a></main>', { status: 401, headers: pageHeaders });
    }

    if (url.pathname === '/' && request.method === 'GET') return new Response(adminPage, { headers: pageHeaders });
    if (url.pathname.startsWith('/api/admin/')) return adminApi(request, env, userId, url.pathname);
    return text('Not found.', 404);
  },
};
