/**
 * Everything this server knows about LinkedIn's signed-out HTML.
 *
 * LinkedIn gives a signed-out visitor far less than X does, and takes it away
 * faster. A public profile or company page renders once or twice and then turns
 * into an auth wall; feeds and search are not served at all. What it does put on
 * a public page is JSON-LD - `ProfilePage` with a `Person`, or an
 * `Organization` - which is a real contract and survives redesigns, so that is
 * what gets read. Open Graph tags are the fallback.
 *
 * Unlike the X parser, this one runs in node against the page's HTML rather than
 * inside the page. LinkedIn redirects on entry - to a locale host, or to its
 * wall - and anything evaluated in the page loses its execution context when it
 * does. Reading a string cannot lose a context, and JSON-LD needs no DOM.
 */

export interface PublicEntity {
  kind: "person" | "organization" | "unknown";
  name: string | null;
  headline: string | null;
  description: string | null;
  image: string | null;
  url: string | null;
  location: string | null;
  /** Employees for a company; nothing for a person - LinkedIn hides that signed out. */
  size: string | null;
  industry: string | null;
  website: string | null;
}

export function extractEntity(html: string): PublicEntity {
  const meta = (property: string) => {
    const pattern = new RegExp(
      `<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']`,
      "i",
    );
    const reversed = new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${property}["']`,
      "i",
    );
    const found = pattern.exec(html)?.[1] ?? reversed.exec(html)?.[1];
    return found ? decodeEntities(found) : null;
  };

  const graphs: Record<string, unknown>[] = [];
  for (const block of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const parsed = JSON.parse(block[1] ?? "null");
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const entry of list) {
        if (entry && typeof entry === "object") {
          graphs.push(entry as Record<string, unknown>);
          const nested = (entry as Record<string, unknown>)["@graph"];
          if (Array.isArray(nested)) {
            for (const child of nested) {
              if (child && typeof child === "object") graphs.push(child as Record<string, unknown>);
            }
          }
        }
      }
    } catch {
      // A page with one malformed block still has the others.
    }
  }

  const typed = (want: string) =>
    graphs.find((graph) => {
      const type = graph["@type"];
      return Array.isArray(type) ? type.includes(want) : type === want;
    });

  const str = (value: unknown): string | null =>
    typeof value === "string" && value.trim() ? value.trim() : null;

  const person = typed("Person");
  const organization = typed("Organization");
  const node = person ?? organization;

  const address = node?.["address"] as Record<string, unknown> | undefined;
  const location =
    str(address?.["addressLocality"]) ??
    (address?.["addressCountry"] ? str(address["addressCountry"]) : null);

  const image = node?.["image"];
  const imageUrl =
    str(image) ?? (image && typeof image === "object" ? str((image as Record<string, unknown>)["contentUrl"]) : null);

  return {
    kind: person ? "person" : organization ? "organization" : "unknown",
    name: str(node?.["name"]) ?? meta("og:title"),
    headline: str(node?.["jobTitle"]) ?? str(node?.["alternateName"]),
    description: str(node?.["description"]) ?? meta("og:description"),
    image: imageUrl ?? meta("og:image"),
    url: str(node?.["url"]) ?? meta("og:url"),
    location,
    size: str((node?.["numberOfEmployees"] as Record<string, unknown> | undefined)?.["value"]),
    industry: str(node?.["industry"]),
    website: organization ? str(organization["sameAs"]) : null,
  };
}

/**
 * Posts on a company page, when LinkedIn happens to render them to a signed-out
 * visitor. It often does not, which is why this returns an empty list rather
 * than throwing - the caller reports the access state separately.
 */
export function extractCompanyPosts(): {
  urn: string | null;
  url: string | null;
  text: string;
  publishedAt: string | null;
  reactions: string | null;
  comments: string | null;
}[] {
  const out: ReturnType<typeof extractCompanyPosts> = [];
  const cards = document.querySelectorAll(
    '[data-urn*="activity"], [data-id*="activity"], article.main-feed-activity-card',
  );

  for (const card of Array.from(cards)) {
    const text = (
      card.querySelector('[class*="description"], [class*="commentary"], p')?.textContent ?? ""
    )
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;

    const urn = card.getAttribute("data-urn") ?? card.getAttribute("data-id");
    const href = card.querySelector<HTMLAnchorElement>('a[href*="/posts/"], a[href*="/feed/update/"]')
      ?.href;
    const time = card.querySelector("time");

    const count = (selector: string) => {
      const raw = card.querySelector(selector)?.textContent ?? "";
      const match = /([\d.,]+\s*[KMB]?)/i.exec(raw.trim());
      return match ? match[1]!.replace(/\s+/g, "") : null;
    };

    out.push({
      urn,
      url: href ?? null,
      text,
      publishedAt: time?.getAttribute("datetime") ?? null,
      reactions: count('[class*="reaction"], [data-test-id*="reaction"]'),
      comments: count('[class*="comment"], [data-test-id*="comment"]'),
    });
  }
  return out;
}

/**
 * LinkedIn's auth wall is a rendered page with a 200 status, so the status line
 * says nothing. The body has to be read.
 */
export function detectAccessState(html: string): "ok" | "walled" | "not-found" | "empty" {
  const text = visibleText(html);
  if (/page not found|this page doesn't exist|check the url/i.test(text)) return "not-found";
  if (
    /class="[^"]*authwall|data-test-id="auth-wall"|id="public_profile_contextual-sign-in"/i.test(html) ||
    /sign in to view|join linkedin|sign up to see|to view .{0,20}full profile/i.test(text)
  ) {
    return "walled";
  }
  return text.length > 200 ? "ok" : "empty";
}

/** Everything that is not markup, script or style. */
function visibleText(html: string) {
  return decodeEntities(
    html
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ");
}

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
