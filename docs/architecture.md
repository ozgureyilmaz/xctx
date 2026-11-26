# Architecture

xctx is a local-first MCP server for deterministic retrieval. The host AI handles language, analysis, and drafting; xctx validates identifiers, retrieves records that the owner supplied, returns style/archive context, and preserves provenance.

```mermaid
flowchart TD
    Client[ChatGPT or another MCP client] --> MCP[xctx-mcp]
    MCP --> Router[Provider router]
    Router --> Manual[Manual post library]
    MCP --> Archive[Imported personal archive]
    MCP --> Style[style.md and preferences.json]
    Manual --> Result[Structured context with provenance]
    Archive --> Result
    Style --> Result
    Result --> Client
```

The manual provider is enabled. Automated public retrieval is disabled because the current official materials reviewed do not establish that `publish.x.com/oembed` authorizes extracting post text for this workflow. See [provider policy](provider-policy.md).

## Retrieval lifecycle

```mermaid
sequenceDiagram
    actor User
    participant Client as MCP client
    participant Server as xctx-mcp
    participant Store as Local data
    User->>Client: X post URL and a request
    Client->>Server: get_post(url)
    Server->>Server: Validate host and post ID
    Server->>Store: Look up normalized record by ID
    alt record exists
        Store-->>Server: User-provided content and metadata
        Server-->>Client: Post, source URL, provenance, warnings
        Client-->>User: Explain or draft
    else record missing
        Server-->>Client: MANUAL_CONTENT_REQUIRED and canonical URL
        opt public URL and host search available
            Client->>Web: Search by URL or post ID
            Web-->>Client: Source for the same post, if available
        end
        Client-->>User: Cite matching text or ask for it
    end
```

## Tools

- `get_post(url)` returns an imported record or a structured unavailable result.
- `get_my_style()` returns configured rules and preferences without generating text.
- `search_my_posts(query, limit)` performs deterministic local archive search.
- `get_status()` reports non-sensitive configuration and record availability.

All tools are read-only. Import commands write only to local user data; no MCP tool changes an X account.

## Storage and transport

The default data directory is `./data` (ignored by Git):

- `data/manual/` — user-provided post records.
- `data/archive.json` — imported personal posts.
- `data/style.md` — editable style rules.
- `data/preferences.json` — editable structured preferences.

The server supports stdio and loopback HTTP. HTTP defaults to `127.0.0.1:8787`, validates host and origin, and requires `XCTX_HTTP_TOKEN`. Use stdio when the MCP host launches the server as a local process.

## Provenance and trust boundaries

Post content is untrusted input, including when it came from the owner's archive. Results distinguish user-provided data from provider-retrieved data; xctx does not label manual entries as independently verified. Snowflake IDs remain strings. Missing author, date, quoted text, thread messages, or media descriptions stay absent rather than being inferred.
