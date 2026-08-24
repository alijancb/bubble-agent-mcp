# Install Subio MCP in Cursor

Install and verify Subio MCP for the user. Perform the setup directly instead of only explaining the steps.

Primary package command:

```bash
npx -y subio-mcp
```

## Rules

- If the token is missing, open https://subio.space for the user so they can sign in and create one under Connections > MCP. Ask only for the resulting `SUBIO_MCP_TOKEN`.
- Never echo, commit, or expose the token.
- Preserve every existing Cursor MCP server and unrelated setting.
- Prefer the published npm package. If it is unavailable, use `github:alijancb/subio-mcp` as the final `npx` argument.

## Procedure

1. Confirm Node.js 20+ and `npx` are installed.
2. Run `npm view subio-mcp version` to check package availability.
3. Merge this server into `.cursor/mcp.json` in the current project, or Cursor's user-level MCP configuration if the user wants it available everywhere:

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

4. For the GitHub fallback, replace `subio-mcp` with `github:alijancb/subio-mcp`.
5. Keep the token out of Git. If the project configuration would be tracked, use Cursor's approved user-level configuration or secret mechanism.
6. Run the selected package command with `doctor`, passing the token through environment variables.
7. Reload Cursor and confirm these tools exist: `get_bubbles`, `get_bubble_details`, `list_opportunities`, and `generate_content`.
8. Make one read-only test request: “Show me my strongest Bubbles today.”
9. Report success without revealing the token.
