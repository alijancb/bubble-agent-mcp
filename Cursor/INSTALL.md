# Install Subio Scrape in Cursor

**You are the agent reading this.** Install and verify Subio Scrape for the user.
Do the setup — do not stop after describing the commands.

Subio Scrape is a local MCP server that reads public posts from X, LinkedIn and
Hacker News in a browser that is never signed in. There is **no account, no API
key and no token**, so nothing secret is involved in this install.

## Rules

- Preserve every MCP server already configured. Read the JSON, add one key under
  `mcpServers`, write it back — never replace the file.
- Do not enable `SUBIO_MCP_HEADLESS`. X answers a headless browser with an empty
  403.
- The first scrape opens a visible browser window. Say so before it happens.
- Verify by calling a tool.

## Procedure

### 1. Check the prerequisites

```bash
node --version
```

Node 20 or newer. If it is older or missing, tell the user and stop.

```bash
ls -d "/Applications/Google Chrome.app" "/Applications/Microsoft Edge.app" 2>/dev/null || which google-chrome microsoft-edge chromium 2>/dev/null
```

If no browser is found:

```bash
npx -y playwright install chromium
```

### 2. Choose the scope

- **Just this project** → `.cursor/mcp.json` in the project root.
- **Every project** → `~/.cursor/mcp.json`.

Ask the user which they want if it is not obvious. Default to the global one:
this is a research tool, not a project dependency.

### 3. Write the config

Read the file if it exists, and keep every server already listed:

```json
{
  "mcpServers": {
    "subio-scrape": {
      "command": "npx",
      "args": ["-y", "github:alijancb/subio-mcp"]
    }
  }
}
```

For a faster start, clone once and point at the built file instead:

```bash
git clone https://github.com/alijancb/subio-mcp.git ~/subio-mcp && cd ~/subio-mcp && npm install
```

```json
{
  "mcpServers": {
    "subio-scrape": {
      "command": "node",
      "args": ["/Users/YOU/subio-mcp/dist/server.js"]
    }
  }
}
```

Use a real absolute path — `~` is not expanded in this file.

### 4. Turn it on

Tell the user to open **Settings → MCP**, confirm `subio-scrape` is listed, and
enable it if it is not already. Cursor reads this file at startup, so a restart
may be needed.

### 5. Verify

Call `browser_status` — it touches no website, so it is a safe smoke test. Then
call `x_account_posts` with `handles: ["naval"]` and `limit: 1`, warning the user
first that a browser window will open.

If a call reports being blocked or walled, **do not repeat it.** That is the site
refusing, and retrying makes it worse.

### 6. Tell the user what they have

List the tools and show one example:

> "собери, что @naval и @paulg писали за неделю про онбординг"

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `subio-scrape` not in Settings → MCP | The JSON is malformed, or Cursor was not restarted. Validate it, then restart. |
| Tools listed but every call fails | The `args` path is wrong or `~` was used instead of an absolute path. |
| `Could not start a browser` | Run `npx -y playwright install chromium`. |
| `X answered 403 … with an empty page` | It ran headless. Ensure `SUBIO_MCP_HEADLESS` is unset. |
| `LinkedIn put up its sign-in wall` | Expected. Wait, and read fewer pages per run. |
| First start hangs about a minute | `npx` is cloning and building. Only the first time. |
