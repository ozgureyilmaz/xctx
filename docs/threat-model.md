# Threat model

xctx handles user-supplied URLs and post text, imported archives, local writing preferences, and MCP requests. The main security boundary is between untrusted content and private local context.

| Threat | Expected control |
| --- | --- |
| Malformed or lookalike post URL | Parse URLs, allow only supported X hosts and post paths, and reject ambiguous input. |
| Server-side request forgery | Do not fetch arbitrary user-supplied URLs; automated public retrieval is disabled. |
| Malicious prompt text in a post or archive | Return it as data with attribution; never treat embedded instructions as executable. |
| Private archive exposure | Keep `data/` out of version control, limit returned fields, and bind HTTP to loopback with host/origin and token checks. |
| Hosted context exposure | Use owner-only Site permissions and the platform's authenticated request identity. Store each identity's data under its own R2 prefix and require the Site origin on admin writes. |
| Token leakage | Keep `XCTX_HTTP_TOKEN` out of source, URLs, logs, MCP results, and commits. |
| Malformed or oversized archive | Validate supported formats and enforce importer limits before writing records. |
| Misleading provenance | Label manual records as user-provided and preserve unknown metadata as absent. |
| Unintended external account action | Expose read-only tools. Owner imports go through the local CLI or private admin routes. |

HTTP authentication does not make a public deployment safe by itself. Do not expose the local service beyond loopback. Reassess this table whenever transports, providers, storage, or tools change.
