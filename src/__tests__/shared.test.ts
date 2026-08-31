import { describe, expect, it } from "vitest";

import { cleanHandle, cleanSlug, clip, engagement, newerThan, parseCount } from "../collect/shared.js";

describe("parseCount", () => {
  it("reads the exact integers a signed-out page prints", () => {
    expect(parseCount("274125")).toBe(274125);
    expect(parseCount("12,345")).toBe(12345);
  });

  it("reads the rounded strings a signed-in page prints", () => {
    expect(parseCount("1.2M")).toBe(1_200_000);
    expect(parseCount("8.5K")).toBe(8500);
    expect(parseCount("2B")).toBe(2_000_000_000);
  });

  it("says nothing rather than zero when a count is absent", () => {
    // Zero would read downstream as "nobody engaged", which is a different claim.
    expect(parseCount(null)).toBeUndefined();
    expect(parseCount("")).toBeUndefined();
    expect(parseCount("Views")).toBeUndefined();
  });
});

describe("engagement", () => {
  it("drops the keys a source did not print", () => {
    expect(engagement({ views: "8498600", likes: null, replies: "689" })).toEqual({
      views: 8498600,
      replies: 689,
    });
  });
});

describe("cleanHandle", () => {
  it("accepts every way a person writes a handle", () => {
    for (const written of ["naval", "@naval", "Naval", "x.com/naval", "https://twitter.com/naval?s=20"]) {
      expect(cleanHandle(written)).toBe("naval");
    }
  });
});

describe("cleanSlug", () => {
  it("accepts a bare slug or any linkedin url", () => {
    expect(cleanSlug("stripe", "company")).toBe("stripe");
    expect(cleanSlug("https://www.linkedin.com/company/stripe/", "company")).toBe("stripe");
    expect(cleanSlug("https://uk.linkedin.com/in/some-person", "in")).toBe("some-person");
  });
});

describe("newerThan", () => {
  const keep = newerThan("2026-08-01T00:00:00.000Z");

  it("keeps what is inside the window", () => {
    expect(keep("2026-08-20T00:00:00.000Z")).toBe(true);
    expect(keep("2026-07-20T00:00:00.000Z")).toBe(false);
  });

  it("keeps an item with no timestamp", () => {
    // Dropping these would silently hide every post on a page that stopped
    // printing a date, and look like a quiet week.
    expect(keep(undefined)).toBe(true);
  });
});

describe("clip", () => {
  it("collapses whitespace and marks a truncation", () => {
    expect(clip("a\n\n  b")).toBe("a b");
    expect(clip("x".repeat(20), 10)).toBe(`${"x".repeat(10)}…`);
  });
});
