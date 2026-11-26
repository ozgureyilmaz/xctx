# ChatGPT integration

ChatGPT Sites can host xctx's MCP tools and create a private plugin when the owner publishes. Sites hosting is currently included with Plus and Pro and subject to shared usage and storage limits. [Sites availability](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites), [Hosting a plugin with ChatGPT Sites](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites)

## Set up the private plugin

1. Follow the [Sites deployment guide](../deployment/sites/README.md) to deploy the Worker to an owner-only Site.
2. In ChatGPT, open **Plugins → Personal → Created by you** and select **xctx**. Complete **Install** or **Connect** if shown.
3. On the plugin card, use **Website** to open your private admin panel. It shows the provider status and tool inventory.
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

Paste the X URL. ChatGPT checks your imports and can search the public web when there is no match. It cites a source for the same post ID and labels excerpts as partial. For an unsourced post, paste its text or attach a screenshot. On chats where search needs to be selected, enable **Web search** from the composer. [ChatGPT web search](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt)

## Local MCP

Use the [local setup](setup.md) for clients that can launch a subprocess or connect to loopback HTTP. Site storage and your local `data/` directory are independent.
