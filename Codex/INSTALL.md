# Install Subio MCP in Codex

Install and verify Subio MCP for the user. Perform the setup directly; do not stop after describing commands.

Primary package command:

```bash
npx -y subio-mcp
```

## Rules

- If the token is missing, open https://subio.space for the user so they can sign in and create one under Connections > MCP. Ask only for the resulting `SUBIO_MCP_TOKEN`.
- Keep the token secret: do not echo it, commit it, or save it inside the user's repository.
- Preserve all existing Codex MCP configuration.
- Prefer the npm package. Use the GitHub fallback if npm reports that the package is unavailable.

## Procedure

1. Verify Node.js 20+ and `npx`:

   ```bash
   node --version
   npx --version
   ```

2. Check package availability:

   ```bash
   npm view subio-mcp version
   ```

3. When the npm package exists, install the MCP server with:

   ```bash
   codex mcp add subio \
     --env SUBIO_MCP_TOKEN=USER_MCP_TOKEN \
     -- npx -y subio-mcp
   ```

4. If the npm package is not available, use:

   ```bash
   codex mcp add subio \
     --env SUBIO_MCP_TOKEN=USER_MCP_TOKEN \
     -- npx -y github:alijancb/subio-mcp
   ```

5. If `codex mcp add` is unavailable, merge the following into `~/.codex/config.toml` without replacing existing configuration:

   ```toml
   [mcp_servers.subio]
   command = "npx"
   args = ["-y", "subio-mcp"]

   [mcp_servers.subio.env]
   SUBIO_MCP_TOKEN = "USER_MCP_TOKEN"
   ```

   Use `github:alijancb/subio-mcp` as the final argument for the GitHub fallback.

## Verify

1. Run the selected package command with `doctor` and the token supplied through environment variables.
2. Confirm `subio` appears in `codex mcp list` if that command is available.
3. Ask the user to restart Codex only if the current session cannot reload MCP servers.
4. Confirm the tools `get_bubbles`, `get_bubble_details`, `list_opportunities`, and `generate_content` are available.
5. Make a read-only test request: “What are my strongest Bubbles today?”
6. Summarize success without exposing the token.
