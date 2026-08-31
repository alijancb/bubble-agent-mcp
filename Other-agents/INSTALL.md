# Install Subio Scrape in any MCP client

**You are the agent reading this.** Install and verify Subio Scrape for the user.
Do the setup — do not stop after describing the commands.

Subio Scrape is a local MCP server that reads public posts from X, LinkedIn and
Hacker News in a browser that is never signed in. There is **no account, no API
key and no token**, so nothing secret is involved in this install.

It speaks MCP over **stdio**. Any client that can launch a command and talk to it
over stdin/stdout can run it.

## Rules

- Preserve every MCP server already configured. Merge one entry; never replace a
  config file.
- Do not enable `SUBIO_MCP_HEADLESS`. X answers a headless browser with an empty
  403.
- The first scrape opens a visible browser window. Say so before it happens.
- Verify by calling a tool.

## 1. Prerequisites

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

## 2. The command to configure

This is the whole server, whatever the client:

```
command: npx
args:    ["-y", "github:alijancb/subio-mcp"]
```

Or, after a local clone — faster to start, easier to update:

```bash
git clone https://github.com/alijancb/subio-mcp.git ~/subio-mcp && cd ~/subio-mcp && npm install
```

```
command: node
args:    ["/absolute/path/to/subio-mcp/dist/server.js"]
```

Always use an absolute path. Most of these config files do not expand `~`.

## 3. Where each client keeps its config

Find the user's actual file before writing — these are defaults and can be moved.

| Client | File | Shape |
| --- | --- | --- |
| **Windsurf** | `~/.codeium/windsurf/mcp_config.json` | `{ "mcpServers": { … } }` |
| **Cline** (VS Code) | `cline_mcp_settings.json`, via the extension's MCP Servers pane | `{ "mcpServers": { … } }` |
| **VS Code** (Copilot agent mode) | `.vscode/mcp.json` in the project | `{ "servers": { … } }` — note the different key |
| **Zed** | `settings.json`, via **Agent → Settings** | `{ "context_servers": { … } }` |
| **Anything else** | Look for an "MCP servers" section in its settings | Usually `mcpServers` |

The common JSON shape:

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

If the client's key is `servers` or `context_servers`, use that name instead and
keep the value identical.

If a client offers a UI for adding an MCP server, prefer it over editing the file
by hand — it writes the file in the shape that client expects.

## 4. Restart

Almost every client reads MCP config only at startup. Restart it, then confirm
`subio-scrape` appears in its tool list.

## 5. Verify

Call `browser_status`. It touches no website, so it is a safe smoke test:

```json
{ "signedIn": false, "headless": false, "onBlock": "reading stops. Nothing here retries a refusal." }
```

Then call `x_account_posts` with `handles: ["naval"]` and `limit: 1`, after
warning the user that a browser window will open. A post with engagement counts
means it works.

If a call reports being blocked or walled, **do not repeat it.** That is the site
refusing, and retrying makes it worse.

## 6. Tell the user what they have

| Tool | Reads |
| --- | --- |
| `x_account_posts` | Posts from named X accounts, with exact counts. `match` filters by keyword or hashtag |
| `x_account_profile` | Bio, followers, post count |
| `linkedin_page` | A public company or person page |
| `linkedin_company_posts` | A company's posts, when LinkedIn serves them signed out |
| `hackernews_search` | Hacker News stories and comments |
| `browser_status` | What browser, from where, how fast |
| `browser_close` | Close the window early |

There is deliberately no X search tool: signed out, X serves account timelines
but no search, hashtags or explore. A topic on X is answered by reading the
accounts that discuss it with `match`.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| No tools appear | Client not restarted, or the config key is wrong for this client (`servers` vs `mcpServers`). |
| Tools appear, every call fails | Wrong path in `args`, or `~` used instead of an absolute path. |
| `Could not start a browser` | Run `npx -y playwright install chromium`. |
| `X answered 403 … with an empty page` | It ran headless. Ensure `SUBIO_MCP_HEADLESS` is unset and a desktop session exists. |
| `LinkedIn put up its sign-in wall` | Expected. Wait, and read fewer pages per run. |
| `not-found: X sent @… to its signup page` | Usually a typo in the handle. |
| The client shows a "server crashed" error | Run the command by hand in a terminal. It should start and wait silently; anything printed to stdout would break the protocol. |
