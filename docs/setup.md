# Local setup

## Requirements

- Node.js 24 or later
- npm

## Install

```sh
npm ci
npm run build
npm run mcp:stdio
```

For an MCP client that launches a subprocess, use the built entry point directly so stdout carries only protocol messages. Adapt the paths to your checkout and place this entry in the client's MCP server configuration.

```json
{
  "mcpServers": {
    "xctx": {
      "command": "node",
      "args": ["/absolute/path/to/xctx/dist/src/index.js"],
      "env": { "XCTX_DATA_DIR": "/absolute/path/to/xctx/data" }
    }
  }
}
```

Development and checks:

```sh
npm run dev
npm run typecheck
npm test
npm run lint
npm run test:integration
npm run smoke
```

## Add a post

Provide the original URL and copied content:

```sh
npm run import:post -- \
  --url "https://x.com/example/status/123" \
  --text "The post text you copied"
```

Or import a JSON record from a file:

```sh
npm run import:post -- --file ./post.json
```

`url` and `text` are required. Optional fields are `authorName`, `username`, `publishedAt` (ISO 8601), `quotedText`, `thread` (entries with `text` and optional `url`), `notes`, and `mediaDescriptions` (strings). The post is stored by its URL's ID. Importing the same ID again replaces that record. The response identifies manual content as user-provided.

## Import your own archive

Download your own archive from [X account settings](https://x.com/settings/download_your_data), then pass the ZIP file or extracted archive path:

```sh
npm run import:archive -- ./x-archive.zip
```

The importer supports ZIP files, extracted directories, tweet exports such as `tweets.js`, and normalized JSON. It deduplicates by string ID and replaces the previous local writing archive after successful parsing. The command prints record, duplicate, and rejection counts. Keep the downloaded archive and generated data out of Git.

## Personal writing context

Start from the editable style and preferences examples.

```sh
mkdir -p data
cp -n context/style.example.md data/style.md
cp -n context/preferences.example.json data/preferences.json
```

Edit `data/style.md` for style rules and `data/preferences.json` for optional structured preferences. Keep invented examples in the synthetic examples section. The MCP tool reports their provenance separately from examples you supply.

## HTTP mode

HTTP listens on loopback (`127.0.0.1`) on port `8787` by default. Override the port with `XCTX_PORT`. Requests are checked for host and origin and authenticated with `XCTX_HTTP_TOKEN`.

```sh
export XCTX_HTTP_TOKEN="$(openssl rand -hex 32)"
XCTX_PORT=8787 npm run mcp:http
```

Configure the trusted local MCP client with the same token in its private environment or secret settings. Do not bind this private context service to a public interface. Do not put the token in source files, URLs, logs, or commits.

## Diagnostics

Inspect the current provider behavior for a post URL:

```sh
npm run test:post -- "https://x.com/example/status/123"
```

This diagnostic does not authorize or activate disabled providers. Current operation uses imported records only; an unimported post should produce an explicit manual-content-required result.

## Common issues

- **Post unavailable:** import its text or screenshot context; a URL alone cannot supply the content.
- **Style missing:** create `data/style.md` and retry. `data/preferences.json` is optional.
- **Archive empty:** check that the input is your downloaded archive and that it contains a supported post export.
- **HTTP authentication fails:** set the same `XCTX_HTTP_TOKEN` in the server environment and the trusted client configuration.
- **Port is in use:** choose another local `XCTX_PORT`.
