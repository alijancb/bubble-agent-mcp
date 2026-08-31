import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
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
}
