import { politenessMs } from "./config.js";
import { log } from "./errors.js";

/**
 * One clock per host, shared by the browser and by the plain HTTP collectors.
 *
 * They have to share it: reading r/saas in a page and reading the same feed over
 * fetch are the same host asking the same question twice, and Reddit in
 * particular answers a second request inside its window with a 429 rather than
 * with data. Pacing is not politeness theatre here - unpaced, this server stops
 * working within a minute.
 */
const lastLoadAt = new Map<string, number>();

/** Hosts that want much more room than the default gap. */
const HOST_INTERVAL_MS: Record<string, number> = {
  "www.reddit.com": 20_000,
  "old.reddit.com": 20_000,
};

export async function paceHost(host: string): Promise<void> {
  const gap = HOST_INTERVAL_MS[host] ?? politenessMs();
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
 * A paced fetch that respects `Retry-After` once. Beyond one retry it gives up
 * and says so: an agent looping on a rate limit is how a client gets banned
 * rather than throttled.
 */
export async function politeFetch(url: string, init?: RequestInit): Promise<Response> {
  const host = new URL(url).host;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await paceHost(host);
    const response = await fetch(url, init);
    if (response.status !== 429 || attempt === 1) return response;

    const header = Number(response.headers.get("retry-after"));
    const wait = Math.min(Number.isFinite(header) && header > 0 ? header * 1000 : 30_000, 60_000);
    log("pace", `${host} answered 429; waiting ${wait / 1000}s and trying once more`);
    await new Promise((done) => setTimeout(done, wait));
  }

  throw new Error(`${host} kept answering 429`);
}
