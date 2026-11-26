# Provider policy and source review

**Reviewed:** 2026-11-26. This records the product's source review; it is not legal advice or an authorization from X.

## Current decision

The manual provider returns content supplied by the owner and marks it as user-provided. On a miss, xctx can direct the client to its own web search. The client may use public sources that contain the text and identify the exact X post. xctx makes no outbound request and stores no web results.

## Official sources

- [X Terms of Service](https://x.com/en/tos) (effective October 9, 2026) say users may access X only through currently available published interfaces and prohibit scraping without X's express written permission.
- [How to embed a post](https://help.x.com/en/using-x/how-to-embed-a-post) documents an `Embed post` flow that opens `publish.x.com` to customize and copy embed code. It notes that protected posts cannot be embedded. This guide describes embedding; it does not establish permission to extract post text from oEmbed for AI context retrieval.
- [X Developer Policy](https://docs.x.com/developer-terms/policy) requires developers to use the API as documented, obtain access and comply with applicable usage policies, and keep stored X content current. It restricts redistribution of X content and describes circumstances requiring written permission.
- [X Developer Agreement](https://docs.x.com/developer-terms/agreement) licenses API/content use only within approved terms and describes X's rights and restrictions.
- [X API pricing](https://docs.x.com/x-api/getting-started/pricing) charges per post read. [X's hosted MCP](https://docs.x.com/tools/mcp) is backed by an enrolled X API app. The read-only mode limits actions and still uses API credits.

The official embed guide and developer materials reviewed do not provide a basis to treat `https://publish.x.com/oembed` as permission for automated extraction and forwarding into this product. Therefore the endpoint is not used. No live X or oEmbed provider request has been made by xctx.

## Reconsidering a provider

Before enabling any automated provider, review the current endpoint documentation, terms and product purpose; establish explicit permission for this use and any storage or transfer; confirm there is no billing path; then record the evidence and test the behavior. If any of those points is uncertain, leave the provider disabled and request user-supplied content.

The official X API is not enabled. It requires developer access and currently has usage-based pricing, so adding it would violate the zero-additional-cost invariant even if an access tier is available. No paid API key or automatic fallback is configured.
