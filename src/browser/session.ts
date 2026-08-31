import type { BrowserContext, Page } from "playwright";

import { browserChannel, browserProfilePath, headless } from "../config.js";
import { AccessError, log } from "../errors.js";
import { paceHost, resetPacing } from "../net.js";

/**
 * Cookies that mean "signed in" on the two sites this server reads. They are
 * deleted before every run.
 *
 * The product's promise is that it reads what a signed-out visitor is shown.
 * That promise is only worth anything if it is enforced rather than intended -
 * a user who once opened this profile by hand and logged in would otherwise
 * silently turn every later read into an authenticated one.
 */
const SESSION_COOKIES = ["auth_token", "ct0", "twid", "li_at", "li_rm", "JSESSIONID", "liap"];

let context: BrowserContext | null = null;
/** One page load at a time. Parallel tabs against one host is what gets noticed. */
let queue: Promise<unknown> = Promise.resolve();

export async function withPage<T>(url: string, run: (page: Page) => Promise<T>): Promise<T> {
  const task = queue.then(async () => {
    const ctx = await open();
    await paceHost(new URL(url).host);
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    return run(page);
  });
  // Keep the chain alive even when this call rejects, or one failure poisons
  // every later tool call.
  queue = task.then(
    () => undefined,
    () => undefined,
  );
  return task as Promise<T>;
}

async function open(): Promise<BrowserContext> {
  if (context) return context;

  const { chromium } = await import("playwright").catch(() => {
    throw new AccessError(
      "browser-missing",
      "Playwright is not installed. Run `npx playwright install chromium` once.",
    );
  });

  // Prefer a Chrome the machine already has over Playwright's own 150MB
  // download. Both are served happily; only headless is not.
  const channels = browserChannel() ? [browserChannel()] : ["chrome", "msedge", undefined];
  let lastError: unknown = new Error("no browser could be started");

  for (const channel of channels) {
    try {
      context = await chromium.launchPersistentContext(browserProfilePath(), {
        channel,
        headless: headless(),
        viewport: { width: 1280, height: 1400 },
      });
      log("browser", `driving ${channel ?? "bundled chromium"}${headless() ? " headless" : ""}`);
      break;
    } catch (error) {
      lastError = error;
    }
  }

  if (!context) {
    // Playwright's message is a multi-line ASCII box; the first line is the part
    // that says what went wrong.
    const detail = lastError instanceof Error ? lastError.message.split("\n")[0] : String(lastError);
    throw new AccessError(
      "browser-missing",
      `Could not start a browser: ${detail}. Install Google Chrome, or run \`npx playwright install chromium\`.`,
    );
  }

  await signOut(context);
  return context;
}

async function signOut(ctx: BrowserContext) {
  const before = await ctx.cookies();
  const found = before.filter((cookie) => SESSION_COOKIES.includes(cookie.name));
  if (found.length === 0) return;
  for (const cookie of found) {
    await ctx.clearCookies({ name: cookie.name, domain: cookie.domain }).catch(() => undefined);
  }
  log("browser", `cleared ${found.length} session cookie(s); reading signed out`);
}

export async function closeBrowser() {
  await context?.close().catch(() => undefined);
  context = null;
  resetPacing();
}

export function browserIsOpen() {
  return context !== null;
}
