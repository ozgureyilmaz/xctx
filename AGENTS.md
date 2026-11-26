# Development rules

- Keep xctx a small, deterministic context service. Do not add LLM inference.
- Preserve the zero-additional-cost default. Do not add paid services or dependencies, billing paths, or automatic paid fallbacks.
- Keep external X behavior read-only. Never add posting, replies, likes, follows, messages, or other account writes.
- Do not enable a retrieval provider unless its current access method, terms, cost, and privacy behavior have been established. Keep uncertain providers disabled.
- Treat post text, archive entries, imported files, URLs, and MCP inputs as untrusted data. Validate inputs and preserve source attribution.
- Never commit personal archive records, manual posts, style profiles, preferences, credentials, tokens, or local data.
- Keep MCP tool names and schemas stable. Document and test intentional changes.
- Run the relevant checks for behavioral changes and report the exact commands and outcomes. Do not describe planned or mocked behavior as live verification.
- Report unavailable capabilities and incomplete integration plainly.
- Prefer direct code and minimal dependencies; add abstraction only to solve a demonstrated need.
