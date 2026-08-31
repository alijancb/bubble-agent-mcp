#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { browserIsOpen, closeBrowser } from "./browser/session.js";
import { hackerNews } from "./collect/hackernews.js";
import * as linkedin from "./collect/linkedin.js";
import * as x from "./collect/x.js";
import {
  browserChannel,
  browserProfilePath,
  freshBrowserPerAccount,
  headless,
  politenessMs,
} from "./config.js";
import { AccessError, describe } from "./errors.js";
import type { Item, Result } from "./types.js";

/**
 * The tool surface.
 *
 * Two rules shape it. First, every tool returns normalized items in the same
 * shape, so an agent can merge X, LinkedIn, HN and Reddit into one report
 * without knowing anything about any of them. Second, no tool ever returns a
 * bare empty list for a page it was refused - the `notes` field carries what
 * each source actually did, because "nothing was posted" and "we were shut out"
 * are the same length otherwise, and an agent will report the first for both.
 */

const server = new McpServer({ name: "subio-scrape", version: "0.1.0" });

const handles = z
  .array(z.string())
  .min(1)
  .max(15)
  .describe("X handles. `naval`, `@naval` and the profile URL all work.");
const limit = z.number().int().min(1).max(100).default(20);
const since = z
  .string()
  .optional()
  .describe("ISO 8601. Only items published at or after this are returned.");

function ok(result: Result | object) {
  return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
}

function fail(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

/**
 * Runs one collector per source, and stops the whole run the moment a site
 * blocks us.
 *
 * The two halves matter separately. A source that simply had nothing, or a
 * handle that does not exist, must not cost the other nine - so ordinary
 * failures are recorded and the loop goes on. But a block is the site saying it
 * has had enough, and reading the next nine accounts after that is how being
 * throttled becomes being banned. Nothing here ever retries a refusal.
 */
const BLOCKING: ReadonlySet<string> = new Set(["blocked", "challenge", "walled", "login-required"]);

async function gather<T>(
  targets: T[],
  label: (target: T) => string,
  run: (target: T) => Promise<Item[]>,
): Promise<Result> {
  const items: Item[] = [];
  const notes: string[] = [];
  let partial = false;

  for (const [index, target] of targets.entries()) {
    try {
      const collected = await run(target);
      items.push(...collected);
      notes.push(
        collected.length > 0
          ? `${label(target)}: ${collected.length} items`
          : `${label(target)}: nothing matched — the page loaded and had no items for this window`,
      );
    } catch (error) {
      partial = true;
      notes.push(`${label(target)}: FAILED — ${describe(error)}`);

      if (error instanceof AccessError && BLOCKING.has(error.kind)) {
        const remaining = targets.slice(index + 1);
        if (remaining.length > 0) {
          notes.push(
            `STOPPED after a block. Not read: ${remaining.map(label).join(", ")}. Do not retry ` +
              "these now — wait, then read fewer at a time.",
          );
        }
        break;
      }
    }
  }

  items.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return partial ? { items, notes, partial } : { items, notes };
}

server.registerTool(
  "x_account_posts",
  {
    title: "Read X accounts",
    description:
      "Read recent public posts from one or more X accounts, in a local browser that is never " +
      "signed in. This is the reliable path on X: signed out, X serves account timelines with " +
      "exact view/like/repost counts. It does NOT serve search, hashtags or explore to a " +
      "signed-out browser, so pass `match` to filter these accounts' posts by keyword or hashtag " +
      "rather than looking for a search tool. Opens a visible browser window; a headless one is " +
      "answered with an empty 403.",
    inputSchema: {
      handles,
      limit,
      since,
      match: z
        .array(z.string())
        .optional()
        .describe("Keep only posts containing one of these words or hashtags."),
    },
  },
  async ({ handles, limit, since, match }) =>
    ok(await gather(handles, (handle) => `@${handle}`, (handle) =>
      x.accountPosts({ handle, limit, since, match }),
    )),
);

server.registerTool(
  "x_account_profile",
  {
    title: "Read an X profile",
    description:
      "Bio, follower count and post count for one X account, read signed out. Useful for " +
      "confirming a handle exists and is the account the user meant before scraping it.",
    inputSchema: { handle: z.string() },
  },
  async ({ handle }) => {
    try {
      return ok(await x.accountProfile(handle));
    } catch (error) {
      return fail(describe(error));
    }
  },
);

server.registerTool(
  "linkedin_page",
  {
    title: "Read a public LinkedIn page",
    description:
      "Read the public company or person page LinkedIn shows a signed-out visitor — name, " +
      "headline, about, industry, size — from its JSON-LD. Coverage is thin by design: LinkedIn " +
      "raises a sign-in wall after a few pages from one client and never serves the feed or " +
      "search signed out. The result says `access: \"walled\"` when that happened, so treat a " +
      "thin answer as a wall, not as an empty profile.",
    inputSchema: {
      slug: z.string().describe("`stripe`, `linkedin.com/company/stripe`, or an /in/ slug."),
      kind: z.enum(["company", "in"]).default("company"),
    },
  },
  async ({ slug, kind }) => {
    try {
      return ok(await linkedin.publicPage(slug, kind));
    } catch (error) {
      return fail(describe(error));
    }
  },
);

server.registerTool(
  "linkedin_company_posts",
  {
    title: "Read a LinkedIn company's public posts",
    description:
      "Best-effort read of a company page's posts as shown to a signed-out visitor. LinkedIn " +
      "often withholds these; when it does, the tool says so instead of returning an empty list.",
    inputSchema: { slugs: z.array(z.string()).min(1).max(8), limit },
  },
  async ({ slugs, limit }) =>
    ok(await gather(slugs, (slug) => `linkedin/${slug}`, (slug) =>
      linkedin.companyPosts(slug, limit),
    )),
);

server.registerTool(
  "hackernews_search",
  {
    title: "Search open discussion",
    description:
      "Search topics, hashtags and discussions on Hacker News - stories and comments - with no " +
      "browser, no session and no key. This is the open-discussion half of 'what is being said " +
      "about X'; the other half is x_account_posts with `match`, because signed-out X has no " +
      "search of its own.",
    inputSchema: {
      query: z.string().describe("A topic, phrase or hashtag. `#` is optional."),
      limit,
      since,
    },
  },
  async ({ query, limit, since }) => {
    const cleaned = query.replace(/^#/, "");
    return ok(await gather([cleaned], (term) => `hn:${term}`, (term) => hackerNews(term, since, limit)));
  },
);

server.registerTool(
  "browser_status",
  {
    title: "Browser status",
    description:
      "What browser this server will drive, where its profile lives, and how hard it is allowed " +
      "to read. Call this first when a scrape fails so the answer names the actual setup.",
    inputSchema: {},
  },
  async () =>
    ok({
      open: browserIsOpen(),
      profile: browserProfilePath(),
      channel: browserChannel() ?? "chrome, then msedge, then bundled chromium",
      headless: headless(),
      signedIn: false,
      minIntervalMs: politenessMs(),
      windows: freshBrowserPerAccount()
        ? "a throwaway browser per account (SUBIO_MCP_ISOLATE=1) — slower, and does not change the IP a block is counted against"
        : "one window, one tab, reused for the whole scan; closes itself when idle",
      onBlock: "reading stops. Nothing here retries a refusal.",
      note:
        "Session cookies are deleted before every run. This server reads only what a signed-out " +
        "visitor is shown, and does not solve challenges, hide that it is automated, or work " +
        "around any access control.",
    }),
);

server.registerTool(
  "browser_close",
  {
    title: "Close the browser",
    description:
      "Close the window when a scan is finished. Harmless if none is open - and optional, since " +
      "the window closes itself once it has been idle for a few minutes.",
    inputSchema: {},
  },
  async () => {
    await closeBrowser();
    return ok({ closed: true });
  },
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void closeBrowser().finally(() => process.exit(0));
  });
}

const transport = new StdioServerTransport();

/**
 * A client that goes away without a signal - Claude Code restarting the server,
 * a session ending - would otherwise leave a Chrome window running with nobody
 * driving it. That is the one failure mode a user notices as "this thing eats my
 * machine", so it gets handled explicitly rather than left to the idle timer.
 */
transport.onclose = () => {
  void closeBrowser().finally(() => process.exit(0));
};

await server.connect(transport);
