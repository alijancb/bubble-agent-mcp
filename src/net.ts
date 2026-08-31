import { politenessMs } from "./config.js";
import { log } from "./errors.js";

/**
 * One clock per host, shared by the browser and by the plain HTTP collectors.
 *
 * They have to share it: opening a page and calling an API on the same host are
 * the same address asking twice, and the sites this server reads answer a second
 * request inside their window with a 403 or a 429 rather than with data. Pacing
 * is not politeness theatre - unpaced, this server stops working within a
 * minute, and stays stopped for longer than the time it saved.
 */
const lastLoadAt = new Map<string, number>();

/** Hosts that want more room than the default gap. */
const HOST_INTERVAL_MS: Record<string, number> = {};

export async function paceHost(host: string): Promise<void> {
  const base = HOST_INTERVAL_MS[host] ?? politenessMs();
  // Reading exactly every four seconds is a signature no person produces. The
  // jitter costs nothing and is the cheapest thing here that actually helps.
  const gap = base * (0.75 + Math.random() * 0.5);
  const previous = lastLoadAt.get(host);
  if (previous !== undefined) {
    const wait = previous + gap - Date.now();
    if (wait > 0) {
      log("pace", `waiting ${Math.round(wait / 100) / 10}s before the next ${host} request`);
      await new Promise((done) => setTimeout(done, wait));
    }
  }
  lastLoadAt.set(host, Date.now());
}

export function resetPacing() {
  lastLoadAt.clear();
}

/**
 * A paced fetch that does not retry.
 *
 * When a host answers 403 or 429 it has told us something, and asking again is
 * how a client turns being throttled into being banned. The gap between
 * requests is the thing that prevents this; a retry only spends it.
 */
export async function politeFetch(url: string, init?: RequestInit): Promise<Response> {
  await paceHost(new URL(url).host);
  return fetch(url, init);
}
