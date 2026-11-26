import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { localDataDirectory, localHttpConfig } from './config.js';
import { XctxError } from './errors.js';
import { createLocalRepository } from './local.js';
import { startLocalHttp } from './mcp/http.js';
import { createMcpServer } from './mcp/server.js';

async function main() {
  const repository = createLocalRepository(localDataDirectory());
  const [transport, ...extra] = process.argv.slice(2);
  if (extra.length || (transport !== undefined && transport !== '--http')) {
    throw new XctxError('INTERNAL_ERROR', 'Usage: xctx-mcp [--http]');
  }
  if (transport === '--http') {
    const http = await startLocalHttp(repository, localHttpConfig());
    console.error(`xctx-mcp listening on ${http.url}`);
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      process.once(signal, () => { void http.close(); });
    }
  } else {
    serveStdio(() => createMcpServer(repository, 'stdio'));
  }
}

main().catch((error: unknown) => {
  const message = error instanceof XctxError ? error.message : 'Check the local configuration and transport.';
  console.error(`xctx-mcp could not start. ${message}`);
  process.exitCode = 1;
});
