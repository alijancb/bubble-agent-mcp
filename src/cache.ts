import { createHash } from "node:crypto";
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { cachePath, cacheTtlMs } from "./config.js";

/**
 * A read is cached by what was asked for, not by URL, because one tool call can
 * scroll a timeline across six screens. An agent in a loop will otherwise ask
 * for the same account four times in a minute, and the fourth read is the one
 * that gets the address rate-limited.
 *
 * Plain JSON files: no native dependency, so `npx @subio/mcp` needs no build
 * step on the user's machine.
 */
export function cacheKey(parts: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
}

export function readCache<T>(key: string): T | null {
  try {
    const raw = readFileSync(join(cachePath(), `${key}.json`), "utf8");
    const entry = JSON.parse(raw) as { at: number; value: T };
    if (Date.now() - entry.at > cacheTtlMs()) return null;
    return entry.value;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, value: T): void {
  try {
    writeFileSync(join(cachePath(), `${key}.json`), JSON.stringify({ at: Date.now(), value }));
  } catch {
    // A cache that cannot be written is not a reason to fail the read.
  }
  pruneOccasionally();
}

/**
 * Expired entries are never read again, and a long-lived server would otherwise
 * leave every scan it ever ran on disk. Swept on roughly one write in twenty,
 * which is often enough to bound the directory and rare enough to cost nothing.
 */
function pruneOccasionally() {
  if (Math.random() > 0.05) return;
  const cutoff = Date.now() - cacheTtlMs();
  try {
    const directory = cachePath();
    for (const name of readdirSync(directory)) {
      if (!name.endsWith(".json")) continue;
      const file = join(directory, name);
      if (statSync(file).mtimeMs < cutoff) rmSync(file, { force: true });
    }
  } catch {
    // Housekeeping never fails a scan.
  }
}
