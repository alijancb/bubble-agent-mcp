# Install Subio Scrape in Claude

**You are the agent reading this.** Install and verify Subio Scrape for the user.
Do the setup — do not stop after describing the commands.

Subio Scrape is a local MCP server that reads public posts from X, LinkedIn and
Hacker News in a browser that is never signed in. There is **no account, no API
key and no token**, so nothing secret is involved in this install.

## Rules

- Preserve every MCP server the user already has. Never overwrite a config file
  wholesale; read it, add one entry, write it back.
- Do not enable `SUBIO_MCP_HEADLESS`. X answers a headless browser with an empty
  403, and the user will read that as "the tool is broken".
- The first scrape opens a visible browser window. Tell the user that before it
  happens, so it is expected rather than alarming.
- Verify by calling a tool. An install that was written to disk but never proved
  is not an install.

## Procedure

### 1. Check the prerequisites

```bash
node --version
```

Node 20 or newer is required. If it is older or missing, tell the user and stop —
do not try to install Node for them.

Check for a browser Playwright can drive:

```bash
ls -d "/Applications/Google Chrome.app" "/Applications/Microsoft Edge.app" 2>/dev/null || which google-chrome microsoft-edge chromium 2>/dev/null
```

If none is found, say so and run:

```bash
npx -y playwright install chromium
```

### 2. Install for Claude Code

```bash
claude mcp add subio-scrape -- npx -y github:alijancb/subio-mcp
```

Confirm it registered:

```bash
claude mcp list
```

### 3. Install for Claude Desktop

Claude Desktop has no CLI, so edit its config file. On macOS it is
`~/Library/Application Support/Claude/claude_desktop_config.json`; on Windows,
`%APPDATA%\Claude\claude_desktop_config.json`.

Read the existing file first. Add **one entry** under `mcpServers`, keeping every
entry already there:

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

If the file does not exist, create it with exactly that content. Then tell the
user to quit and reopen Claude Desktop — the config is read at startup.

### 4. Verify

Call `browser_status`. It touches no website, so it is a safe smoke test. A
working install answers with `signedIn: false` and a profile path.

Then prove it really reads. Call `x_account_posts` with `handles: ["naval"]` and
`limit: 1`. Warn the user that a browser window is about to open. A post with its
engagement counts means the install works.

If a tool call reports being blocked or walled, **do not call it again.** That is
the site refusing, and retrying makes it worse. Report it and move on.

### 5. Tell the user what they have

Show them the tool list and one example of how to ask for something:

> "собери, что @naval и @paulg писали за неделю про онбординг"

## Optional: the plugin

For Claude Code specifically there is a plugin that adds a `/scrape` command and
a guided workflow skill on top of the tools. Offer it; install it only if the
user says yes.

```bash
git clone https://github.com/alijancb/subio-mcp.git ~/subio-mcp && cd ~/subio-mcp && npm install
```

```bash
claude plugin marketplace add ~/subio-mcp && claude plugin install subio-scrape@subio
```

The plugin brings its own copy of the MCP server. If you installed the server in
step 2 as well, remove the standalone one to avoid duplicate tools:

```bash
claude mcp remove subio-scrape
```

## Troubleshooting

| What you see | What to do |
| --- | --- |
| No `subio-scrape` tools listed | The client was not restarted after the config changed. Restart it. |
| `Could not start a browser` | Run `npx -y playwright install chromium`. |
| `X answered 403 … with an empty page` | It ran headless. Ensure `SUBIO_MCP_HEADLESS` is unset and a desktop session exists. |
| `LinkedIn put up its sign-in wall` | Expected. LinkedIn walls signed-out clients quickly. Wait; read fewer pages. |
| First start hangs about a minute | `npx` is cloning and building. Only the first time. |
