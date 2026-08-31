import { withPage } from "../browser/session.js";
import { cacheKey, readCache, writeCache } from "../cache.js";
import { AccessError, log } from "../errors.js";
import { detectAccessState, extractPosts, extractProfile } from "../parse/x.js";
import type { Item } from "../types.js";
import { NAME_SHIM, cleanHandle, clip, engagement, isoOrUndefined, newerThan } from "./shared.js";

/**
 * X serves an account timeline to a signed-out browser. It does not serve
 * search, hashtags or explore to one - those redirect to a login wall. So this
 * module reads accounts and nothing else, and a topic is answered by reading
 * the accounts that talk about it (see `collect/topic.ts`).
 */

export interface AccountRequest {
  handle: string;
  limit: number;
  since?: string;
  /** Keep only posts matching one of these, case-insensitively. */
  match?: string[];
}

export async function accountPosts(request: AccountRequest): Promise<Item[]> {
  const handle = cleanHandle(request.handle);
  if (!handle) throw new AccessError("not-found", `"${request.handle}" is not a handle`);

  const key = cacheKey(["x:posts", handle, request.limit, request.since ?? null]);
  const cached = readCache<Item[]>(key);
  const posts = cached ?? (await readTimeline(handle, request.limit, request.since));
  if (!cached) writeCache(key, posts);

  return filter(posts, request.match);
}

function filter(posts: Item[], match: string[] | undefined) {
  if (!match || match.length === 0) return posts;
  const needles = match.map((term) => term.toLowerCase().replace(/^#/, ""));
  return posts.filter((post) => {
    const haystack = post.text.toLowerCase();
    return needles.some((needle) => haystack.includes(needle));
  });
}

async function readTimeline(handle: string, limit: number, since?: string): Promise<Item[]> {
  const url = `https://x.com/${encodeURIComponent(handle)}`;

  return withPage(url, async (page) => {
    let status = 0;
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      status = response?.status() ?? 0;
    } catch (error) {
      throw new AccessError(
        "navigation",
        `Could not open ${url}: ${error instanceof Error ? error.message.split("\n")[0] : error}`,
      );
    }

    if (status === 404) throw new AccessError("not-found", `@${handle} does not exist on X.`);

    // X answers a blocked request with a bare 403 and an empty document, so the
    // page has nothing to read and only the status says what happened. The
    // answer is never to disguise the browser - it is to run a visible one and
    // to read less often.
    if (status === 403 || status === 429) {
      throw new AccessError(
        "blocked",
        `X answered ${status} for @${handle} with an empty page. It does this to headless browsers ` +
          "and to clients reading too fast. Run without SUBIO_MCP_HEADLESS=1, wait a few minutes, " +
          "and read fewer accounts per run.",
      );
    }

    await page.evaluate(NAME_SHIM);
    await page.waitForSelector("article", { timeout: 15_000 }).catch(() => undefined);

    // X answers a handle that does not exist with a 200 and a redirect into its
    // signup flow, which reads as an ordinary empty page. Only the address bar
    // says what happened, so it is checked before the body is.
    if (!onProfile(page.url(), handle)) {
      throw new AccessError(
        "not-found",
        `X sent @${handle} to its signup page instead of a profile. Either the handle does not ` +
          "exist, or X declined to serve it signed out. Check the spelling first.",
      );
    }

    const state = await page.evaluate(detectAccessState);
    if (state === "login-required") {
      throw new AccessError(
        "login-required",
        `X asked for a login on @${handle}. This server never signs in, and does not retry a ` +
          "refusal. Account timelines are normally public - wait, then read fewer accounts.",
      );
    }
    if (state === "challenge") {
      throw new AccessError(
        "challenge",
        "X served a challenge page. This server does not try to get past those, and does not ask " +
          "again. Leave it alone for a while.",
      );
    }
    if (state === "empty") return [];

    const keep = newerThan(since);
    const seen = new Set<string>();
    const items: Item[] = [];

    // Scroll a few screens rather than chasing an exact count: X virtualizes the
    // timeline, so posts that scroll away are gone from the DOM.
    for (let pass = 0; pass < 6 && items.length < limit; pass += 1) {
      for (const post of await page.evaluate(extractPosts)) {
        if (!post.url || !post.text || seen.has(post.url)) continue;
        seen.add(post.url);
        const publishedAt = isoOrUndefined(post.createdAt);
        if (!keep(publishedAt)) continue;
        items.push({
          source: "x",
          externalId: post.externalId ?? post.url,
          url: post.url,
          author: post.authorUsername ?? handle,
          authorName: post.authorName ?? undefined,
          authorImage: post.authorImage ?? undefined,
          text: clip(post.text),
          publishedAt,
          engagement: engagement({
            views: post.views,
            likes: post.likes,
            replies: post.replies,
            reposts: post.reposts,
          }),
          via: `@${handle}`,
        });
        if (items.length >= limit) break;
      }
      if (items.length >= limit) break;
      await page.mouse.wheel(0, 2400);
      await page.waitForTimeout(900);
    }

    log("x", `@${handle}: ${items.length} posts`);
    return items.slice(0, limit);
  });
}

/** Did we end up on the profile we asked for, or somewhere X sent us instead? */
function onProfile(finalUrl: string, handle: string) {
  try {
    return new URL(finalUrl).pathname.replace(/^\/+|\/+$/g, "").toLowerCase() === handle;
  } catch {
    return false;
  }
}

export interface Profile {
  handle: string;
  name?: string;
  bio?: string;
  image?: string;
  followers?: number;
  following?: number;
  posts?: number;
  url: string;
}

export async function accountProfile(rawHandle: string): Promise<Profile> {
  const handle = cleanHandle(rawHandle);
  const url = `https://x.com/${encodeURIComponent(handle)}`;
  const key = cacheKey(["x:profile", handle]);
  const cached = readCache<Profile>(key);
  if (cached) return cached;

  const profile = await withPage(url, async (page) => {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    const status = response?.status() ?? 0;
    if (status === 404) throw new AccessError("not-found", `@${handle} does not exist on X.`);
    if (status === 403 || status === 429) {
      throw new AccessError("blocked", `X answered ${status} for @${handle}.`);
    }
    if (!onProfile(page.url(), handle)) {
      throw new AccessError(
        "not-found",
        `X sent @${handle} to its signup page instead of a profile. Either the handle does not ` +
          "exist, or X declined to serve it signed out.",
      );
    }
    await page.evaluate(NAME_SHIM);
    const raw = await page.evaluate(extractProfile);
    return {
      handle: raw.handle ?? handle,
      name: raw.name ?? undefined,
      bio: raw.bio ?? undefined,
      image: raw.image ?? undefined,
      followers: raw.followers ?? undefined,
      following: raw.following ?? undefined,
      posts: raw.posts ?? undefined,
      url,
    } satisfies Profile;
  });

  writeCache(key, profile);
  return profile;
}
