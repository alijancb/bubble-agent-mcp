# Contributing

Issues and pull requests are welcome.

## Getting set up

```bash
git clone https://github.com/alijancb/subio-mcp.git && cd subio-mcp && npm install
```

`npm install` builds the server, so `dist/server.js` is ready afterwards.

```bash
npm run check
```

That is typecheck plus tests, and it is what CI runs.

```bash
npm run build && node scripts/probe.mjs
```

The probe starts the built server over stdio the way a real client does and calls
the tools that need no browser. Run it before opening a PR: it catches a bad tool
schema and anything written to stdout — both of which appear inside an agent as a
silent hang rather than as an error.

```bash
node scripts/live.mjs
```

The manual counterpart. It opens a browser and reads the real sites, so it is not
in CI. Run it when you touch a parser or the browser session, and paste what it
printed into your PR.

## Where things live

| Path | |
| --- | --- |
| `src/server.ts` | The tool surface. Descriptions here are read by agents — they are behaviour, not documentation |
| `src/browser/session.ts` | One window, pacing, signing out, idle close |
| `src/collect/` | One module per source |
| `src/parse/x.ts` | Everything known about X's markup |
| `src/parse/linkedin.ts` | The same for LinkedIn, parsed as HTML in node |
| `skills/`, `commands/` | The Claude Code plugin's workflow |

## Things that are decisions, not accidents

Please do not "fix" these without opening an issue first. Each cost a debugging
cycle, and several are load-bearing for the project's promise:

- **The browser is visible by default.** X answers a headless browser with an
  empty 403. The fix is a real window, never a disguise.
- **Nothing retries a refusal, and the first block ends the run.** See
  [SECURITY.md](SECURITY.md).
- **There is no X search tool.** Signed out, X serves account timelines and no
  search. A tool that returned nothing every time would be worse than its absence.
- **The LinkedIn parser does not run in the page.** LinkedIn redirects on entry
  and destroys the execution context; reading the HTML as a string is immune to
  that rather than lucky about it.
- **Collectors return `notes`, not just items.** A blocked source and a quiet week
  are both zero items, and an agent will report the second for both unless told.

## Adding a source

A new source needs to be readable **without signing in** and without pretending
to be something it is not. If it takes a session, a fake user agent, or a solved
challenge, it does not belong here.

It needs four things:

1. A module in `src/collect/` returning `Item[]` in the shape in `src/types.ts`.
2. Parsing separated from fetching, so the parser can be tested from a fixture —
   see `src/parse/__tests__/linkedin.test.ts`.
3. A refusal that is distinguishable from an empty result: throw `AccessError`
   with the right `kind`, never return `[]` for a page you were denied.
4. A tool in `src/server.ts` whose description tells an agent what the source
   does *not* cover. Agents believe tool descriptions.

## Commits and PRs

Explain **why**, not what — the diff shows what. If you fixed something the code
does not make obvious, say what it looked like when it was broken; that is
usually the most valuable line in the message.

Keep one change per PR, and say what you ran to check it.
