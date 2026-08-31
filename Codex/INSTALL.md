# Install Subio Scrape in Codex

**You are the agent reading this.** Install and verify Subio Scrape for the user.
Do the setup — do not stop after describing the commands.

Subio Scrape is a local MCP server that reads public posts from X, LinkedIn and
Hacker News in a browser that is never signed in. There is **no account, no API
key and no token**, so nothing secret is involved in this install.

## Rules

- Preserve every MCP server already in the user's Codex config. Merge one entry;
  never rewrite the file.
- Do not enable `SUBIO_MCP_HEADLESS`. X answers a headless browser with an empty
  403.
- The first scrape opens a visible browser window. Say so before it happens.
- Verify by calling a tool, not by reading the config back.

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

### 2. Add the server

```bash
codex mcp add subio-scrape -- npx -y github:alijancb/subio-mcp
```

Then list what is registered, and check that nothing that was there before is
gone:

```bash
codex mcp list
```

### 3. If `codex mcp add` is not available

Merge this into `~/.codex/config.toml`. **Read the file first** and keep every
existing section — Codex configuration lives in the same file as everything else.

```toml
[mcp_servers.subio-scrape]
command = "npx"
args = ["-y", "github:alijancb/subio-mcp"]
```

If the user prefers a local clone — faster to start, and easier to update — use
this instead:

```toml
[mcp_servers.subio-scrape]
command = "node"
args = ["/Users/YOU/subio-mcp/dist/server.js"]
```

after running:

```bash
git clone https://github.com/alijancb/subio-mcp.git ~/subio-mcp && cd ~/subio-mcp && npm install
```

`npm install` builds the server, so `dist/server.js` exists afterwards. Replace
`/Users/YOU` with the real absolute path — a relative path will not resolve.

Restart Codex so it reads the config.

### 4. Verify

Call `browser_status` first. It touches no website and is a safe smoke test; a
working install answers with `signedIn: false` and a profile path.

Then call `x_account_posts` with `handles: ["naval"]` and `limit: 1`, after
warning the user that a browser window will open. A post with engagement counts
means it works.

If a call reports being blocked or walled, **do not repeat it.** That is the site
refusing, and retrying makes it worse.

### 5. Tell the user what they have

List the seven tools and give one example of asking for something in plain
language:

> "собери, что @naval и @paulg писали за неделю про онбординг"

## Troubleshooting

| What you see | What to do |
| --- | --- |
| No `subio-scrape` tools | Codex was not restarted after the config changed. |
| `Could not start a browser` | Run `npx -y playwright install chromium`. |
| `X answered 403 … with an empty page` | It ran headless. Ensure `SUBIO_MCP_HEADLESS` is unset and a desktop session exists. |
| `LinkedIn put up its sign-in wall` | Expected. Wait, and read fewer pages per run. |
| `not-found: X sent @… to its signup page` | Usually a typo in the handle. |
| First start hangs about a minute | `npx` is cloning and building. Only the first time. |
