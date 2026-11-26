# Privacy and data handling

## Local data

By default, xctx stores imported records and personal writing context under `./data`:

- manual posts: `data/manual/`
- archive: `data/archive.json`
- style rules: `data/style.md`
- preferences: `data/preferences.json`

This directory is ignored by Git. The owner can remove local data by deleting these files and folders. Keep the original archive in a private location and remove it when no longer needed.

## Data flow

The local server reads local records and returns only the requested context through MCP. Stdio is local to the host process. HTTP is restricted to loopback by default and protected with host/origin validation and `XCTX_HTTP_TOKEN`. No X login or browser credentials are collected; no automated provider receives requests.

When the owner sends a tool result to ChatGPT, the result becomes part of that ChatGPT interaction. OpenAI Site hosting can also involve Site prompts, instructions, uploaded or referenced files, code, artifacts, URLs, access settings, storage, metadata, logs, and operational data as described in the [Sites data guidance](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites). Review account and workspace settings before sending personal context.

On a public post lookup miss, the host may search for the canonical URL or post ID. xctx strips URL tracking parameters and directs the host to keep personal archive and style context out of the query. The host applies its own search and data settings. [ChatGPT web search](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt)

The hosted adapter stores imported context in private Site storage under the authenticated user's Site-scoped identity. Keep the Site owner-only. The admin page includes a control to remove that user's imported Site data.

## Data minimization

Import only your own posts needed for writing context. The importer is not intended for direct messages, contacts, credentials, cookies, advertising data, or other account data. Do not commit any personal records, style settings, access tokens, or archives.

This is a local-first design; it does not provide legal compliance guarantees. Check the data handling terms of any MCP host you connect.
