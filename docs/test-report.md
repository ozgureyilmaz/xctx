# Test report

Verified on November 26, 2026 using Node.js 24.22.3 for the portable project.

| Check | Result |
| --- | --- |
| `npm ci` | Installed the locked dependencies. |
| `npm run typecheck` and `npm run lint` | Passed. |
| `npm run build` and `npm run build:sites` | Built the Node entry point and Sites Worker. |
| `npm test` | 18 passed, 0 failed, 0 skipped. |
| `npm run test:integration` | 6 passed, 0 failed, 0 skipped. |
| `npm run smoke` | 2 passed, 0 failed, 0 skipped. |
| `npm run dev` and `npm run mcp:stdio` | Started and exited cleanly when stdin closed. |
| `npm run mcp:http` | An authenticated SDK client listed four tools and called `get_status`. |
| `npm run test:post -- https://x.com/example/status/123` | Returned `MANUAL_CONTENT_REQUIRED` with exit status 1 for an unimported URL. |

The automated suite uses synthetic context. A real MCP SDK client exercised stdio and loopback HTTP, including tool discovery, calls, structured results and failure handling. The Worker tests use the SDK with an in-memory R2 substitute. They cover initial discovery, imports, data isolation, invalid origins and uncredentialed access. A separate check loaded the built Worker bundle and called its four-tool inventory and status method.

## Hosted verification

The owner-only ChatGPT Site was published with MCP enabled and the platform provisioned its plugin. Unauthenticated requests to the live admin API and MCP endpoint both returned HTTP 401. A signed-in browser loaded the admin page, read the provider status and MCP inventory, and saw the expected missing-post result from the URL tester.

The plugin appeared in the owner's personal plugin inventory. **Try in chat** opened a new ChatGPT conversation with `@xctx` selected. In that chat, `get_status` returned runtime `sites` with the `manual` provider active, and `get_post` returned `MANUAL_CONTENT_REQUIRED` for an unimported URL. Personal archive and style import were exercised on fixtures in the automated suite. Hosted personal context was empty at verification.

## External providers

The manual provider is active. Automated X retrieval is disabled and no live X or oEmbed provider requests were made. [Provider policy](provider-policy.md)
