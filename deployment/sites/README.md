# ChatGPT Sites adapter

The Sites adapter reuses the shared xctx tool definitions and handlers. It does not implement a second retrieval path. `deployment/sites/worker.ts` exposes the MCP endpoint at `POST /mcp` through the MCP SDK's stateless HTTP handler. It supports modern protocol discovery and retains the SDK's stateless legacy path. The `/` page is a private owner interface.

## Build

From the repository root, run:

```sh
npm run build:sites
```

This bundles the Worker as `dist/server/index.js`. If the current checkout has `.openai/hosting.json`, the build validates and copies it to `dist/.openai/hosting.json`. The hosting manifest must retain the registered `project_id` and declare `"r2": "BUCKET"`, `"d1": null`, and `"capabilities": ["mcp"]`.

## Deploy privately

1. Create an owner-only Site named `xctx` in ChatGPT Work.
2. Use a separate private source checkout and add the Site's assigned `project_id` and the binding and capability fields above to `.openai/hosting.json`.
3. Run `npm ci`, `npm run test:integration`, and `npm run build:sites`.
4. Sync the source through the Site's hosting workflow and publish the matching Worker build privately. Confirm owner-only access and the resulting plugin card.
5. Sign in to the Site, check provider and storage status, and connect the plugin in a new ChatGPT conversation. [ChatGPT integration](../../docs/chatgpt-integration.md)

For a ChatGPT Work handoff:

> Deploy the Worker from `https://github.com/ozgureyilmaz/xctx` to an owner-only ChatGPT Site named xctx. Follow deployment/sites/README.md. Keep the assigned manifest in the private checkout. Use the BUCKET binding and MCP capability, verify all four read-only tools, and publish privately within the included Sites allowance. Use synthetic fixtures for tests and leave personal context empty.

## Private storage and access

The Worker requires the Site forwarded `oai-authenticated-user-id` on the admin page, admin API, and MCP endpoint. It derives a stable SHA-256 namespace from that Site-scoped identity; users therefore cannot read another user's stored records if Site access is ever expanded. No identity values or imported content are logged. The admin API accepts writes only with an exact same-origin `Origin` header. There is no CORS allowance.

The `BUCKET` R2 binding holds normalized manual posts, a normalized archive projection, and one parsed style profile plus its editable Markdown source. Archive imports replace the prior archive in one object write. Style profile and source are also written together in one object. Manual posts are stored by validated post ID. The admin page can remove the current identity's entire namespace.

The Sites UI accepts JSON archives and uncompressed `tweets.js` assignments, up to 8 MB. ZIP extraction and CSV/NDJSON are not supported in Sites. Manual imports and style notes are parsed with the shared schemas before storage. Imported text remains untrusted content; it is returned as data and never executed. Automatic X retrieval remains disabled.

## Private owner interface

The interface includes provider status, imported-post lookup, manual post import, Markdown style editing, archive import, tool inventory, connection instructions, and removal of imported data. Post lookup displays content as text and honors the shared resolver, which only finds previously imported posts.

After publishing a private Site with MCP enabled, Sites provides its private plugin. The account owner can connect it under ChatGPT's **Plugins → Personal → Created by you** area. Only the four shared read-only MCP tools are exposed; admin writes are same-origin HTTP routes and are not MCP tools.

## Checks

```sh
node --import tsx --test tests/sites.test.ts
npm run build:sites
```

The Site environment provisions `BUCKET` and forwards signed-in identity headers. Local fixtures exercise the Worker with a fake R2 binding and do not verify hosted authentication, storage provisioning, or deployment behavior.
