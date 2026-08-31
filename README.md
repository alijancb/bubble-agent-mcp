# subio-mcp

An MCP server that reads public posts from X, LinkedIn, Hacker News and Reddit
in a browser on your own machine — **never signed in.**

The agent opens a real browser window, reads what a signed-out visitor is shown,
and hands back normalized items. It does not log in, does not solve challenges,
does not disguise that it is automated, and does not work around any access
control. When a site refuses, it says so instead of returning an empty list.

## Install

**As a plugin** — gives you the `/scrape` command and the workflow skill as well
as the tools:

```bash
git clone <this repo> ~/subio-mcp && cd ~/subio-mcp && npm install && npm run build
```

Then add it as a marketplace and install:

```bash
claude plugin marketplace add ~/subio-mcp
```

```bash
claude plugin install subio-scrape@subio
```

**As tools only** — no command, no skill:

```bash
claude mcp add subio-scrape -- node ~/subio-mcp/dist/server.js
```

Or drop the repo's `.mcp.json` into a project to share it with a team.

One-time browser setup, only if you have neither Chrome nor Edge installed:

```bash
npx playwright install chromium
```

## Use

```
/scrape
```

It asks what you want — accounts, a topic, a hashtag, a company, open discussion
— reads them, and gives you the result in chat or as a markdown document.

Or just ask in words: *"собери что писали @naval и @paulg за неделю про
онбординг"*.

## Tools

| Tool | Reads |
| --- | --- |
| `x_account_posts` | Posts from named X accounts, with exact view/like/repost counts. `match` filters them by keyword or hashtag |
| `x_account_profile` | Bio, followers, post count for one account |
| `linkedin_page` | The public company or person page, from its JSON-LD |
| `linkedin_company_posts` | A company's posts, when LinkedIn serves them signed out |
| `discussion_search` | Hacker News and Reddit — topics, hashtags, discussion |
| `browser_status` | What browser will be driven, from where, how fast |
| `browser_close` | Close the window |

## What signed-out access actually buys you

Worth knowing before you plan a scan around it:

- **X serves account timelines to a signed-out browser, and serves search to
  nobody.** `x.com/search`, hashtags and explore all redirect to a login wall.
  There is no search tool here because there is no signed-out search — a topic on
  X is answered by reading the accounts that discuss it and filtering with
  `match`.
- **X answers a headless browser with a bare 403 and an empty document.** The
  window is visible by default for that reason. `SUBIO_MCP_HEADLESS=1` exists,
  and mostly does not work.
- **LinkedIn gives the least and takes it away fastest.** A public company or
  person page renders, usually with JSON-LD on it. After a few pages from one
  client it becomes an auth wall — served with a 200 status, so the result says
  `access: "walled"` rather than looking like an empty profile.
- **Reddit closed its `.json` endpoints to sessionless clients** (a plain 403).
  Its `search.rss` feed is still public and is what this server reads, which
  costs the score and comment count. Reddit rate-limits an address hard: one
  request every twenty seconds, enforced here.
- **Hacker News has a real public API** and is the one source with no ceiling.

## Configuration

| Variable | Default | |
| --- | --- | --- |
| `SUBIO_MCP_PROFILE` | `~/.subio-mcp/browser-profile` | Browser profile, kept apart from your own Chrome |
| `SUBIO_MCP_CACHE` | `~/.subio-mcp/cache` | Read cache |
| `SUBIO_MCP_CACHE_TTL_MS` | `1800000` | How long a read counts as fresh |
| `SUBIO_MCP_MIN_INTERVAL_MS` | `4000` | Minimum gap between two loads of one host |
| `SUBIO_MCP_HEADLESS` | unset | `1` runs without a window. X will refuse |
| `SUBIO_MCP_BROWSER` | unset | Force `chrome`, `msedge`, or leave it to pick |

Session cookies (`auth_token`, `ct0`, `li_at`, …) are deleted from the profile
before every run, so the promise on the tin holds even if you once opened that
profile by hand.

## Development

```bash
npm run build && npm test && node scripts/probe.mjs
```

`scripts/probe.mjs` starts the built server over stdio the way a client does and
exercises the two tools that need no browser — it catches a broken build, a bad
tool schema, or anything accidentally written to stdout, all of which look like a
silent hang from inside Claude Code.

The X parser is a port of `apps/scanner/src/lib/collectors/x/parseTimeline.ts` in
the subio monorepo. When X changes its markup, `src/parse/x.ts` is the only file
that needs editing.

The item shape matches `NormalizedSignal` in the subio API
(`services/api/src/subio/signals/contracts.py`), so a scrape can be posted into
the product without an adapter.
