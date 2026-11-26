import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import type { localHttpConfig } from '../config.js';
import type { ContextRepository } from '../repository.js';
import { createMcpServer } from './server.js';

export async function startLocalHttp(repository: ContextRepository, { host, port, token }: ReturnType<typeof localHttpConfig>) {
  let authority = `${host}:${port}`;
  const expected = Buffer.from(`Bearer ${token}`);
  const mcp = createMcpHandler(() => createMcpServer(repository, 'http'), {
    maxRequestBodySize: 32 * 1024,
  });
  const handle = toNodeHandler(mcp);
  const http = createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    if (request.headers.host !== authority || (request.headers.origin !== undefined && request.headers.origin !== `http://${authority}`)) {
      response.writeHead(403).end();
      return;
    }
    if (request.url !== '/mcp') {
      response.writeHead(404).end();
      return;
    }
    const auth = Buffer.from(request.headers.authorization ?? '');
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
      response.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end();
      return;
    }
    void handle(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(port, host, () => {
      http.off('error', reject);
      const address = http.address();
      if (address && typeof address !== 'string') authority = `${host}:${address.port}`;
      resolve();
    });
  });
  return {
    url: `http://${authority}/mcp`,
    async close() {
      await mcp.close();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}
