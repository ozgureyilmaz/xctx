# ChatGPT integration

ChatGPT Sites can host xctx's MCP tools and create a private plugin when the owner publishes. Sites hosting is currently included with Plus and Pro and subject to shared usage and storage limits. [Sites availability](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites), [Hosting a plugin with ChatGPT Sites](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites)

## Set up the private plugin

1. Follow the [Sites deployment guide](../deployment/sites/README.md) to deploy the Worker to an owner-only Site.
2. Open the published Site while signed in as owner. Confirm that the provider status shows manual retrieval and that the tool inventory contains the four read-only xctx tools.
3. In ChatGPT, open **Plugins → Personal → Created by you**. Select **xctx** and complete **Install** or **Connect** if shown.
4. In a new supported ChatGPT conversation, mention `@xctx` and ask for its current provider status. Confirm the answer uses `get_status`.
5. Import a sample post through the private admin page and ask `@xctx` to explain it. Test a missing post and, if you set up writing context, style retrieval and archive search.

A personal Site's URL grants no plugin access on its own. Use the connection flow for your current account and workspace. See the [test report](test-report.md) for observed verification.

## Use xctx in a conversation

```text
@xctx https://x.com/example/status/123 explain this in Turkish
```

```text
@xctx https://x.com/example/status/123 write five quote tweets in my style
```

```text
@xctx find my previous posts about agent harnesses
```

Use the URL of a post you imported. For an unavailable post, provide its copied text or attach a screenshot to the conversation.

## Local MCP

Use the [local setup](setup.md) for clients that can launch a subprocess or connect to loopback HTTP. Site storage and your local `data/` directory are independent.
