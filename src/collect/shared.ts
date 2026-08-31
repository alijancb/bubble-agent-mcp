/**
 * esbuild (behind tsx, and behind most bundlers) compiles named functions with
 * a `__name(fn, "fn")` wrapper to preserve `Function.name`. Playwright
 * serializes the function source into the page, where that helper does not
 * exist. It has to be defined there first, and passed as a string so that it
 * survives compilation itself.
 */
export const NAME_SHIM = "globalThis.__name = globalThis.__name || ((target) => target)";

/** "1.2M" and "12,345" both arrive from sources. Both mean a number. */
export function parseCount(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const match = /^([\d.,]+)\s*([KMB])?$/i.exec(value.trim());
  if (!match) return undefined;
  const digits = Number(match[1]!.replace(/,/g, ""));
  if (!Number.isFinite(digits)) return undefined;
  const scale = { k: 1e3, m: 1e6, b: 1e9 }[match[2]?.toLowerCase() ?? ""] ?? 1;
  return Math.round(digits * scale);
}

export function engagement(entries: Record<string, string | null | undefined>) {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(entries)) {
    const parsed = parseCount(value);
    if (parsed !== undefined) out[key] = parsed;
  }
  return out;
}

/** A handle as X writes it: no @, no url, no case. */
export function cleanHandle(value: string): string {
  const handle = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/^(x|twitter)\.com\//, "");
  return handle.split("/")[0]!.split("?")[0]!.replace(/^@+/, "").trim();
}

/** A LinkedIn slug out of a url or a bare name. */
export function cleanSlug(value: string, kind: "company" | "in"): string {
  const trimmed = value
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^[a-z]{2,3}\.linkedin\.com\//, "")
    .replace(/^www\.linkedin\.com\//, "")
    .replace(/^linkedin\.com\//, "")
    .replace(new RegExp(`^${kind}/`), "");
  return trimmed.split("/")[0]!.split("?")[0]!.trim();
}

export function isoOrUndefined(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Post bodies are short; a stray page of boilerplate is not. */
export function clip(text: string, max = 1200): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  return collapsed.length > max ? `${collapsed.slice(0, max)}…` : collapsed;
}

export function newerThan(since: string | undefined) {
  if (!since) return () => true;
  const cutoff = new Date(since).getTime();
  if (Number.isNaN(cutoff)) return () => true;
  // An item with no timestamp is kept: dropping it would silently hide posts on
  // any page that stops printing one.
  return (publishedAt: string | undefined) =>
    publishedAt === undefined || new Date(publishedAt).getTime() >= cutoff;
}
