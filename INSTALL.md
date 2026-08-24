# Install Subio MCP with your AI agent

No terminal knowledge is required.

## One command

```bash
npx -y subio-mcp
```

## Let your agent install it

1. Open the folder for your AI client below.
2. Download its `INSTALL.md` file.
3. Attach the file to a new conversation with that client.
4. Say: **“Install Subio MCP for me and verify it works.”**
5. If a token is missing, open https://subio.space, sign in, create one under Connections > MCP, and provide it only when asked.

| Client | Agent instruction |
| --- | --- |
| Claude Desktop or Claude Code | [`Claude/INSTALL.md`](Claude/INSTALL.md) |
| Codex | [`Codex/INSTALL.md`](Codex/INSTALL.md) |
| Cursor | [`Cursor/INSTALL.md`](Cursor/INSTALL.md) |
| Any other MCP-compatible agent | [`Other-agents/INSTALL.md`](Other-agents/INSTALL.md) |

The instruction tells the agent to preserve existing MCP servers, configure Subio securely, run diagnostics, and verify the connection.
