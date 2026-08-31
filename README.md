# subio-mcp

An MCP server that reads public posts from X, LinkedIn and Hacker News in a
browser on your own machine — **never signed in.**

The agent opens a real browser window, reads what a signed-out visitor is shown,
and hands back normalized items. It does not log in, does not solve challenges,
does not disguise that it is automated, and does not work around any access
control. When a site refuses, it says so instead of returning an empty list.

## Install

**As a plugin** — gives you the `/scrape` command and the workflow skill as well
as the tools:

```bash
git clone https://github.com/alijancb/subio-mcp.git ~/subio-mcp && cd ~/subio-mcp && npm install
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
| `hackernews_search` | Hacker News — topics, hashtags, open discussion |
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
  person page renders, usually with JSON-LD on it. After a handful of pages from
  one client it becomes an auth wall — served with a 200 status, and carrying an
  `og:title` of its own, so a wall reads as a page named "Sign Up | LinkedIn"
  unless you check for the JSON-LD. Expect to be walled inside one session; a
  walled page that still carries its JSON-LD comes back as `access: "walled"`,
  and one that does not is refused outright.
- **A missing X handle is not a 404.** X answers with a 200 and redirects into
  its signup flow, which reads as an ordinary empty timeline. The final URL is
  what says otherwise, and is checked.
- **Hacker News has a real public API** and is the one source with no ceiling.
- **Reddit was removed rather than worked around.** It closed `/*.json` to
  clients without a session — a plain 403 — and its public RSS feed carries
  neither score nor comment count, so what was left could not be ranked against
  anything else.

## Configuration

| Variable | Default | |
| --- | --- | --- |
| `SUBIO_MCP_PROFILE` | `~/.subio-mcp/browser-profile` | Browser profile, kept apart from your own Chrome |
| `SUBIO_MCP_CACHE` | `~/.subio-mcp/cache` | Read cache |
| `SUBIO_MCP_CACHE_TTL_MS` | `1800000` | How long a read counts as fresh |
| `SUBIO_MCP_MIN_INTERVAL_MS` | `4000` | Minimum gap between two loads of one host |
| `SUBIO_MCP_IDLE_MS` | `300000` | Close the window after this long with nothing to do. `0` never |
| `SUBIO_MCP_HEADLESS` | unset | `1` runs without a window. X will refuse |
| `SUBIO_MCP_BROWSER` | unset | Force `chrome`, `msedge`, or leave it to pick |
| `SUBIO_MCP_ISOLATE` | unset | `1` opens a throwaway browser per account. Read the section above first |

Session cookies (`auth_token`, `ct0`, `li_at`, …) are deleted from the profile
before every run, so the promise on the tin holds even if you once opened that
profile by hand.

## One window, and what to do about blocks

A scan does not open a browser per account. The server keeps a single persistent
context with a single tab and drives every account, company and page through it,
one load at a time — lighter on the machine than a tab per source, and less
conspicuous to the sites being read. The window closes itself five minutes after
the last read, and immediately if the client goes away.

**Nothing here retries a refusal.** A 403, a 429, a challenge or a sign-in wall
is the site answering, and asking again is how being throttled becomes being
banned. More than that: the first block ends the whole run. The remaining
accounts are listed as not read, with a note saying not to retry them now.

If you are getting blocked, the things that help, in order:

1. **Read fewer accounts per run.** This is the whole answer most of the time.
2. **Widen the gap** — `SUBIO_MCP_MIN_INTERVAL_MS=10000`. Reads are already
   jittered by ±25% so they do not arrive on a metronome.
3. **Wait.** A signed-out quota refills. Nothing you change locally makes it
   refill faster.

What does *not* help is a fresh browser per account. Blocks are counted against
your IP address, and a new profile does not change your address — a hundred
brand-new fingerprints from one address is a stronger bot signal than one
returning visitor. `SUBIO_MCP_ISOLATE=1` exists if you want to try it anyway: it
opens a throwaway browser on a throwaway profile for every account and deletes it
afterwards. It costs a browser launch per account, and it resets the cookie-scoped
guest quota — which is working around a limit rather than respecting one, and is
the opposite of every other decision in this server. It is off by default.

## Development

```bash
npm run check && node scripts/probe.mjs
```

`scripts/probe.mjs` starts the built server over stdio the way a client does and
exercises the two tools that need no browser — it catches a broken build, a bad
tool schema, or anything accidentally written to stdout, all of which look like a
silent hang from inside Claude Code.

The X parser is a port of `apps/scanner/src/lib/collectors/x/parseTimeline.ts` in
the subio monorepo, and runs inside the page. When X changes its markup,
`src/parse/x.ts` is the only file that needs editing.

The LinkedIn parser deliberately does not run in the page: LinkedIn redirects on
entry, and anything evaluated in the document loses its execution context when it
does. It reads the HTML as a string in node instead, which makes it immune to
that rather than lucky about it — and testable from a fixture, which is where the
"Sign Up | LinkedIn" case is pinned down.

The item shape matches `NormalizedSignal` in the subio API
(`services/api/src/subio/signals/contracts.py`), so a scrape can be posted into
the product without an adapter.

## History

This repository previously held a different Subio MCP server — one that brought a
live Subio workspace into MCP clients over the Subio API. It was replaced rather
than extended, because a local signed-out scraper and an API client share a name
and nothing else. That work is preserved on the `legacy/subio-api-server` branch
and under the `v0.1.0` tag.
