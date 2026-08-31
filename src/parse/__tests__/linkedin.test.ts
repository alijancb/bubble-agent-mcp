import { describe, expect, it } from "vitest";

import { detectAccessState, extractEntity } from "../linkedin.js";

const COMPANY = `
<html><head>
<meta property="og:title" content="Stripe | LinkedIn" />
<meta property="og:description" content="Stripe builds programmable financial services." />
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"Organization","name":"Stripe",
 "description":"Stripe builds programmable financial services.",
 "url":"https://www.linkedin.com/company/stripe",
 "address":{"addressLocality":"South San Francisco","addressCountry":"US"},
 "sameAs":"https://stripe.com",
 "image":{"contentUrl":"https://media.licdn.com/logo.png"}}
</script>
</head><body><p>${"About this company. ".repeat(20)}</p></body></html>`;

/** What LinkedIn serves once it has decided it has seen enough of you. */
const WALL = `
<html><head><meta property="og:title" content="Sign Up | LinkedIn" /></head>
<body><div class="authwall">Sign in to view Stripe's full profile. Join LinkedIn today.</div>
<p>${"Welcome back. ".repeat(30)}</p></body></html>`;

describe("extractEntity", () => {
  it("reads the JSON-LD a public company page carries", () => {
    expect(extractEntity(COMPANY)).toMatchObject({
      kind: "organization",
      name: "Stripe",
      location: "South San Francisco",
      website: "https://stripe.com",
      image: "https://media.licdn.com/logo.png",
    });
  });

  it("does not mistake the wall's own title for a company", () => {
    // The wall has an og:title of its own, so a name is not evidence that
    // anything was read. Only the absent JSON-LD says the page is not there.
    const parsed = extractEntity(WALL);
    expect(parsed.kind).toBe("unknown");
    expect(parsed.name).toBe("Sign Up | LinkedIn");
  });

  it("decodes the entities LinkedIn escapes into meta tags", () => {
    const html = '<meta property="og:description" content="Stripe &amp; friends &#x2014; payments" />';
    expect(extractEntity(html).description).toBe("Stripe & friends — payments");
  });
});

describe("detectAccessState", () => {
  it("recognises a page that was actually served", () => {
    expect(detectAccessState(COMPANY)).toBe("ok");
  });

  it("recognises the sign-in wall, which arrives with a 200", () => {
    expect(detectAccessState(WALL)).toBe("walled");
  });

  it("does not count script or style text as a rendered page", () => {
    const noise = `<html><body><script>${"x".repeat(500)}</script></body></html>`;
    expect(detectAccessState(noise)).toBe("empty");
  });
});
