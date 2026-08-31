import { cacheKey, readCache, writeCache } from "../cache.js";
import { AccessError, log } from "../errors.js";
import { politeFetch } from "../net.js";
import type { Item } from "../types.js";
import { clip, isoOrUndefined } from "./shared.js";

/**
 * Where a topic, a hashtag or a discussion actually comes from.
 *
 * X does not serve search, hashtags or explore to a signed-out browser - those
 * are the one thing behind its login wall - so a topic cannot be answered by
 * pointing the scraper at `x.com/search`. It is answered two ways instead: by
 * reading accounts that talk about the topic and filtering their posts
 * (`collect/x.ts`), and by reading a place that publishes discussion openly.
 *
 * Hacker News is that place. It has a real public API, needs no browser, no
 * session and no key, and is the only source here with no ceiling - which makes
 * it both the fastest part of any scan and the least intrusive.
 *
 * Reddit used to sit beside it and was removed: it closed `/*.json` to clients
 * without a session, and its public RSS feed carries neither score nor comment
 * count, so what was left could not be ranked against anything else.
 */

const AGENT = "subio-mcp/0.1 (+https://github.com/alijancb/subio-mcp)";

export async function hackerNews(query: string, since: string | undefined, limit: number) {
  const key = cacheKey(["hn", query, since ?? null, limit]);
  const cached = readCache<Item[]>(key);
  if (cached) return cached;

  const params = new URLSearchParams({
    query,
    tags: "(story,comment)",
    hitsPerPage: String(Math.min(limit, 50)),
  });
  if (since) {
    params.set("numericFilters", `created_at_i>${Math.floor(new Date(since).getTime() / 1000)}`);
  }

  const response = await politeFetch(`https://hn.algolia.com/api/v1/search_by_date?${params}`, {
    headers: { "user-agent": AGENT },
  });
  if (response.status === 429 || response.status === 403) {
    throw new AccessError(
      "blocked",
      `Hacker News answered ${response.status}. Reading is paused rather than retried - wait a ` +
        "few minutes before searching again.",
    );
  }
  if (!response.ok) throw new Error(`Hacker News search answered ${response.status}`);
  const payload = (await response.json()) as { hits?: Record<string, unknown>[] };

  const items = (payload.hits ?? []).slice(0, limit).map<Item>((hit) => {
    const id = String(hit["objectID"]);
    const title = typeof hit["title"] === "string" ? hit["title"] : null;
    const body =
      (typeof hit["story_text"] === "string" && hit["story_text"]) ||
      (typeof hit["comment_text"] === "string" && hit["comment_text"]) ||
      title ||
      "";
    return {
      source: "hackernews",
      externalId: id,
      url:
        (typeof hit["url"] === "string" && hit["url"]) ||
        `https://news.ycombinator.com/item?id=${id}`,
      author: typeof hit["author"] === "string" ? hit["author"] : undefined,
      title: title ?? undefined,
      text: clip(stripTags(body)),
      publishedAt: isoOrUndefined(typeof hit["created_at"] === "string" ? hit["created_at"] : null),
      engagement: {
        points: Number(hit["points"] ?? 0) || 0,
        comments: Number(hit["num_comments"] ?? 0) || 0,
      },
      via: `hn:${query}`,
    };
  });

  log("hn", `"${query}": ${items.length} items`);
  writeCache(key, items);
  return items;
}

function stripTags(html: string) {
  return decodeEntities(html).replace(/<[^>]+>/g, " ");
}

/**
 * Both feeds double-escape: `&amp;#39;` for an apostrophe, `&#x2F;` inside a
 * URL. Decoding once leaves the artefacts visible in the output, so this runs
 * until the text stops changing.
 */
function decodeEntities(value: string): string {
  let text = value;
  for (let pass = 0; pass < 3; pass += 1) {
    const decoded = text
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits)))
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&nbsp;/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
    if (decoded === text) break;
    text = decoded;
  }
  return text.trim();
}
