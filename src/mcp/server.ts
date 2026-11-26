import { McpServer } from '@modelcontextprotocol/server';
import type { ContextRepository } from '../repository.js';
import { createToolHandlers, serverInstructions, toolDefinitions, toolResult, version } from '../tools.js';

export function createMcpServer(repository: ContextRepository, runtime: 'stdio' | 'http' | 'sites') {
  const server = new McpServer({ name: 'xctx-mcp', version }, { instructions: serverInstructions });
  const handlers = createToolHandlers(repository, runtime);
  server.registerTool('get_post', toolDefinitions.get_post, async (args) => toolResult(await handlers.get_post(args)));
  server.registerTool('get_my_style', toolDefinitions.get_my_style, async (args) => toolResult(await handlers.get_my_style(args)));
  server.registerTool('search_my_posts', toolDefinitions.search_my_posts, async (args) => toolResult(await handlers.search_my_posts(args)));
  server.registerTool('get_status', toolDefinitions.get_status, async (args) => toolResult(await handlers.get_status(args)));
  return server;
}
