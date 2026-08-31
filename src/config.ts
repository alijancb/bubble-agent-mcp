import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";

function fromHome(value: string | undefined, fallback: string) {
  const raw = value?.trim() || fallback;
  return isAbsolute(raw) ? raw : resolve(homedir(), ".subio-mcp", raw);
}

/**
 * A browser profile of its own, kept out of the user's real Chrome profile.
 * Nothing here ever signs in - the profile exists so that repeated reads look
 * like one returning visitor instead of a hundred brand-new ones.
 */
export function browserProfilePath() {
  return ensureDirectory(fromHome(process.env.SUBIO_MCP_PROFILE, "browser-profile"));
}

export function cachePath() {
  return ensureDirectory(fromHome(process.env.SUBIO_MCP_CACHE, "cache"));
}

/** Headed by default: X answers a headless browser with an empty 403. */
export function headless() {
  return process.env.SUBIO_MCP_HEADLESS === "1";
}

export function browserChannel() {
  return process.env.SUBIO_MCP_BROWSER?.trim() || undefined;
}

/** Minimum gap between two page loads of the same host, in milliseconds. */
export function politenessMs() {
  const parsed = Number(process.env.SUBIO_MCP_MIN_INTERVAL_MS);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 4_000;
}

/**
 * How long the window may sit with nothing to do before it closes itself.
 * `0` keeps it open until the client goes away.
 */
export function idleCloseMs() {
  const parsed = Number(process.env.SUBIO_MCP_IDLE_MS);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 5 * 60_000;
}

export function cacheTtlMs() {
  const parsed = Number(process.env.SUBIO_MCP_CACHE_TTL_MS);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 30 * 60_000;
}

/**
 * Open a throwaway browser on a fresh profile for every account, instead of
 * reading them all through one window.
 *
 * Off by default, and worth understanding before turning on. Blocks from X and
 * LinkedIn are counted against an IP address, and a new profile does not change
 * the address - so this does not prevent the block people reach for it to
 * prevent. What it does change is cookie-scoped state: a signed-out visitor
 * carries a guest token with a quota of its own, and a fresh profile starts a
 * fresh one. That is working around a limit rather than respecting it, which is
 * the opposite of every other decision in this server, and it costs a browser
 * launch - a second and a half, and a couple of hundred megabytes - per account.
 *
 * Pacing, jitter and reading fewer accounts are what actually help.
 */
export function freshBrowserPerAccount() {
  return process.env.SUBIO_MCP_ISOLATE === "1";
}

export function ensureDirectory(path: string) {
  if (!existsSync(path)) mkdirSync(path, { recursive: true });
  return path;
}
