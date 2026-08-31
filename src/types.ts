/**
 * The one item shape every collector in this server returns.
 *
 * It is deliberately the same shape as `NormalizedSignal` in the subio API
 * (`services/api/src/subio/signals/contracts.py`), so a result handed back to
 * the agent can also be posted straight into the product without an adapter.
 */
export interface Item {
  source: SourceName;
  /** Stable id at the source. Post id, story id, urn - whatever the source calls it. */
  externalId: string;
  url: string;
  /** Handle, not display name. `naval`, not `Naval`. */
  author?: string;
  authorName?: string;
  authorImage?: string;
  title?: string;
  text: string;
  /** ISO 8601, or absent when the source did not print one. */
  publishedAt?: string;
  engagement: Record<string, number>;
  /** Which account, query or hashtag produced this item. */
  via: string;
}

export type SourceName = "x" | "linkedin" | "hackernews" | "reddit";

/**
 * Every tool answers with this envelope rather than a bare array. A collector
 * that was blocked and a collector that found nothing look identical in a list
 * of zero items, and an agent will confidently report "quiet week" for both.
 */
export interface Result<T = Item> {
  items: T[];
  /** One line per source read: what was asked, what came back, what refused. */
  notes: string[];
  /** Set when part of the request could not be served at all. */
  partial?: boolean;
}

export interface AccessProblem {
  kind:
    | "login-required"
    | "challenge"
    | "blocked"
    | "walled"
    | "not-found"
    | "browser-missing"
    | "navigation";
  message: string;
}
