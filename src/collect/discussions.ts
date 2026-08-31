import { cacheKey, readCache, writeCache } from "../cache.js";
import { log } from "../errors.js";
import { politeFetch } from "../net.js";
import type { Item } from "../types.js";
import { clip, isoOrUndefined } from "./shared.js";

/**
 * Where a topic, a hashtag or a discussion actually comes from.
 *
 * X does not serve search, hashtags or explore to a signed-out browser - those
 * are the one thing behind its login wall - so a topic cannot be answered by
 * pointing the scraper at `x.com/search`. It is answered two ways instead:
 * by reading accounts that talk about the topic and filtering their posts
 * (`collect/x.ts`), and by reading the places that publish discussion openly.
 *
 * Hacker News and Reddit both do. Neither needs a browser, a session or a key,
 * which makes them the fastest and the least intrusive part of any scan.
 */

const AGENT = "subio-mcp/0.1 (+https://github.com/subio/subio-mcp)";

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

/**
 * Reddit closed `www.reddit.com/*.json` to clients without a session - it now
 * answers a plain 403 - but it still publishes `search.rss` to anyone, which is
 * the endpoint a feed reader uses and exactly the kind of access this server is
 * meant to use. The tradeoff is real and worth knowing: the feed carries the
 * post, the author and the subreddit, but no score and no comment count. Do not
 * paper over that by spoofing a browser user agent at the JSON endpoint.
 */
export async function reddit(
  query: string,
  options: { subreddits?: string[]; since?: string; limit: number },
) {
  const key = cacheKey([
    "reddit",
    query,
    options.subreddits ?? [],
    options.since ?? null,
    options.limit,
  ]);
  const cached = readCache<Item[]>(key);
  if (cached) return cached;

  const scope = options.subreddits?.length
    ? options.subreddits.map((name) => name.replace(/^r\//, ""))
    : [null];

  const cutoff = options.since ? new Date(options.since).getTime() : 0;
  const items: Item[] = [];

  for (const subreddit of scope) {
    const params = new URLSearchParams({ q: query, sort: "new", limit: String(options.limit) });
    if (subreddit) params.set("restrict_sr", "1");
    const base = subreddit
      ? `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/search.rss`
      : "https://www.reddit.com/search.rss";

    const response = await politeFetch(`${base}?${params}`, { headers: { "user-agent": AGENT } });
    if (!response.ok) throw new Error(`Reddit feed answered ${response.status}`);

    for (const entry of parseFeed(await response.text())) {
      // A search feed also returns subreddits themselves (`t5_`). Only posts
      // (`t3_`) are items.
      if (!entry.id.startsWith("t3_")) continue;
      if (cutoff && new Date(entry.updated).getTime() < cutoff) continue;
      items.push({
        source: "reddit",
        externalId: entry.id,
        url: entry.link,
        author: entry.author.replace(/^\/u\//, ""),
        title: entry.title,
        text: clip(stripTags(entry.content)),
        publishedAt: isoOrUndefined(entry.updated),
        // Reddit's public feed prints no score or comment count. An empty object
        // is the honest answer; a zero would read as "nobody engaged".
        engagement: {},
        via: entry.subreddit ? `r/${entry.subreddit}` : `reddit:${query}`,
      });
      if (items.length >= options.limit) break;
    }
    if (items.length >= options.limit) break;
  }

  log("reddit", `"${query}": ${items.length} items`);
  writeCache(key, items);
  return items;
}

interface FeedEntry {
  id: string;
  title: string;
  link: string;
  author: string;
  content: string;
  updated: string;
  subreddit: string | null;
}

/** Atom is regular enough here that a parser dependency would not earn its place. */
function parseFeed(xml: string): FeedEntry[] {
  const entries: FeedEntry[] = [];
  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const block = match[1]!;
    const tag = (name: string) =>
      // `<content type="html">` carries the post body, so attributes have to match too.
      decodeEntities(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(block)?.[1] ?? "");
    entries.push({
      id: tag("id"),
      title: tag("title"),
      link: /<link href="([^"]+)"/.exec(block)?.[1] ?? "",
      author: /<author>[\s\S]*?<name>([\s\S]*?)<\/name>/.exec(block)?.[1]?.trim() ?? "",
      content: tag("content"),
      updated: tag("updated"),
      subreddit: /<category term="([^"]+)"/.exec(block)?.[1] ?? null,
    });
  }
  return entries;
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
