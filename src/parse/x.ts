/**
 * Everything this server knows about the shape of X's HTML lives in this file.
 * Ported from `apps/scanner/src/lib/collectors/x/parseTimeline.ts` in the subio
 * monorepo; when X changes its markup, this is the only file that needs editing.
 *
 * Signed out, X marks every post up as schema.org microdata: exact integer
 * counts, ISO timestamps, the post text as an attribute. Signed in it does not,
 * and has to be read out of `data-testid` nodes and rounded aria labels
 * instead. Microdata is tried first because it is an actual contract rather
 * than a rendering detail - and because signed out is the only way this server
 * ever reads.
 *
 * These functions are serialized and run inside the page, so they cannot close
 * over anything from the module.
 */

export interface ScrapedPost {
  externalId: string | null;
  url: string | null;
  authorName: string | null;
  authorUsername: string | null;
  text: string;
  authorImage: string | null;
  createdAt: string | null;
  views: string | null;
  likes: string | null;
  replies: string | null;
  reposts: string | null;
}

export function extractPosts(): ScrapedPost[] {
  const attr = (root: Element, selector: string) =>
    root.querySelector(selector)?.getAttribute("content")?.trim() || null;

  /**
   * Counters nested inside the author block describe the account (followers,
   * total posts), not this post. Only the ones outside it are about the post.
   */
  const postCounter = (article: Element, action: string) => {
    const nodes = Array.from(
      article.querySelectorAll('[itemtype="https://schema.org/InteractionCounter"]'),
    );
    for (const node of nodes) {
      if (node.closest('[itemprop="author"]')) continue;
      const type = node.querySelector('[itemprop="interactionType"]')?.getAttribute("content") ?? "";
      if (!type.endsWith(action)) continue;
      const count = node.querySelector('[itemprop="userInteractionCount"]')?.getAttribute("content");
      if (count) return count.trim();
    }
    return null;
  };

  const fromMicrodata = (article: Element): ScrapedPost | null => {
    const url = attr(article, '[itemprop="url"]');
    const text = attr(article, '[itemprop="text"]');
    if (!url || !text) return null;

    const author = article.querySelector('[itemprop="author"]');
    return {
      externalId: article.getAttribute("data-tweet-id") ?? attr(article, '[itemprop="identifier"]'),
      url,
      authorName: author ? attr(author, '[itemprop="name"]') : null,
      authorUsername: author ? attr(author, '[itemprop="alternateName"]') : null,
      text,
      authorImage: author ? attr(author, '[itemprop="image"]') : null,
      createdAt:
        attr(article, '[itemprop="datePublished"]') ?? attr(article, '[itemprop="dateCreated"]'),
      views: postCounter(article, "ViewAction"),
      likes: postCounter(article, "LikeAction"),
      replies: postCounter(article, "ReplyAction"),
      reposts: postCounter(article, "ShareAction"),
    };
  };

  const fromTestIds = (article: Element): ScrapedPost | null => {
    const statusLink = Array.from(article.querySelectorAll("a"))
      .map((anchor) => anchor.getAttribute("href") ?? "")
      .find((href) => /\/status\/\d+$/.test(href));
    if (!statusLink) return null;

    const text = (article.querySelector('[data-testid="tweetText"]')?.textContent ?? "").trim();
    if (!text) return null;

    const labelCount = (testId: string) => {
      const node = article.querySelector(`[data-testid="${testId}"]`);
      const label = node?.getAttribute("aria-label") ?? node?.textContent ?? "";
      const match = /([\d.,]+\s*[KMB]?)/i.exec(label.trim());
      return match ? match[1]!.replace(/\s+/g, "") : null;
    };

    const analytics = Array.from(article.querySelectorAll("a")).find((anchor) =>
      (anchor.getAttribute("href") ?? "").endsWith("/analytics"),
    );
    const viewsLabel = analytics?.getAttribute("aria-label") ?? analytics?.textContent ?? "";
    const viewsMatch = /([\d.,]+\s*[KMB]?)/i.exec(viewsLabel.trim());
    const nameText = article.querySelector('[data-testid="User-Name"]')?.textContent ?? "";

    return {
      externalId: /\/status\/(\d+)$/.exec(statusLink)?.[1] ?? null,
      url: `https://x.com${statusLink}`,
      authorName: nameText.split("@")[0]?.trim() || null,
      authorUsername: /^\/([^/]+)\/status\//.exec(statusLink)?.[1] ?? null,
      text,
      authorImage:
        article.querySelector('[data-testid="Tweet-User-Avatar"] img')?.getAttribute("src") ??
        article.querySelector('img[src*="profile_images"]')?.getAttribute("src") ??
        null,
      createdAt: article.querySelector("time")?.getAttribute("datetime") ?? null,
      views: viewsMatch ? viewsMatch[1]!.replace(/\s+/g, "") : null,
      likes: labelCount("like"),
      replies: labelCount("reply"),
      reposts: labelCount("retweet"),
    };
  };

  const posts: ScrapedPost[] = [];
  for (const article of Array.from(document.querySelectorAll("article"))) {
    const post = fromMicrodata(article) ?? fromTestIds(article);
    if (post) posts.push(post);
  }
  return posts;
}

/** The account itself, read off the same signed-out microdata. */
export function extractProfile() {
  const meta = (property: string) =>
    document.querySelector(`meta[property="${property}"]`)?.getAttribute("content")?.trim() ?? null;

  const author = document.querySelector('[itemprop="author"]') ?? document.body;

  const counts = (action: string) => {
    const found: number[] = [];
    for (const node of Array.from(
      author.querySelectorAll('[itemtype="https://schema.org/InteractionCounter"]'),
    )) {
      const type = node.querySelector('[itemprop="interactionType"]')?.getAttribute("content") ?? "";
      if (!type.endsWith(action)) continue;
      const raw = node.querySelector('[itemprop="userInteractionCount"]')?.getAttribute("content");
      const parsed = Number(raw?.trim());
      if (Number.isFinite(parsed)) found.push(parsed);
    }
    return found;
  };

  /**
   * X emits two unlabelled `FollowAction` counters for a profile - following and
   * followers - in an order it does not promise, and prints 0 for either when
   * the account hides it. Larger is followers; that holds for every account
   * worth watching, and the alternative is trusting document order.
   */
  const follow = counts("FollowAction").sort((a, b) => b - a);
  const title = meta("og:title") ?? document.title;

  return {
    name: title.split("(@")[0]?.trim() || null,
    handle: /\(@([^)]+)\)/.exec(title)?.[1] ?? null,
    bio: meta("og:description"),
    image: meta("og:image"),
    followers: follow[0] ?? null,
    following: follow.length > 1 ? (follow[follow.length - 1] ?? null) : null,
    posts: counts("WriteAction")[0] ?? null,
  };
}

/**
 * X shows a login wall rather than an error when it wants a session, redirects
 * to its signup flow when a handle does not exist, and serves a blank body when
 * it refuses outright. Distinguishing these is the difference between reporting
 * "no posts found" and reporting the truth.
 */
export function detectAccessState(): "ok" | "login-required" | "challenge" | "empty" {
  if (document.querySelector("article")) return "ok";
  const body = document.body?.innerText ?? "";
  if (/unusual activity|are you a robot|verify you are human|try again later/i.test(body)) {
    return "challenge";
  }
  if (
    /log in|sign in to x|create your account|continue with (phone|google|apple)|happening now|don.t miss what.s happening/i.test(
      body,
    )
  ) {
    return "login-required";
  }
  return "empty";
}
