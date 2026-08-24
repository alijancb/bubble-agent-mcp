# Install Subio MCP in Claude

You are responsible for installing and verifying Subio MCP for this user. Complete the setup yourself instead of only explaining the steps.

Primary package command:

```bash
npx -y subio-mcp
```

## Rules

- If the token is missing, open https://subio.space for the user so they can sign in and create one under Connections > MCP. Ask only for the resulting `SUBIO_MCP_TOKEN`.
- Treat the token as a secret. Never print it back, commit it, or place it in a project file tracked by Git.
- Do not change unrelated settings.
- Preserve all existing MCP servers when editing a configuration file.
- Prefer the published npm package. If it is not published yet, use the GitHub repository fallback below.

## Install

1. Confirm that Node.js 20 or newer and `npx` are available. If Node.js is missing, install the current Node.js LTS using the safest package manager available on the user's system.
2. Check whether the package is published:

   ```bash
   npm view subio-mcp version
   ```

3. Select one server command:
   - Published package: `npx -y subio-mcp`
   - GitHub fallback: `npx -y github:alijancb/subio-mcp`
4. Configure the `subio` stdio MCP server in the Claude client the user is currently using.

### Claude Code

Merge this server into `.mcp.json` in the current project:

```json
{
  "mcpServers": {
    "subio": {
      "command": "npx",
      "args": ["-y", "subio-mcp"],
      "env": {
        "SUBIO_MCP_TOKEN": "USER_MCP_TOKEN"
      }
    }
  }
}
```

For the GitHub fallback, replace the final argument with `github:alijancb/subio-mcp`.

### Claude Desktop

Merge the same `mcpServers.subio` object into Claude Desktop's existing configuration. Locate the correct configuration path for the user's OS rather than guessing. Keep every existing server intact.

## Verify

1. Run the selected command with `doctor`, passing the token through the process environment.
2. Restart Claude if required.
3. Confirm that the Subio tools are visible: `get_bubbles`, `get_bubble_details`, `list_opportunities`, and `generate_content`.
4. Make one read-only test call such as: “Show me my strongest Bubbles today.”
5. Report only the result and any action the user must take. Never reveal the token.
