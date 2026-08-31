import type { AccessProblem } from "./types.js";

/**
 * Raised when a site declined to show a page. Carries the kind so the tool can
 * tell the agent the difference between "nothing was posted" and "we were shut
 * out", which a zero-length array cannot.
 */
export class AccessError extends Error {
  constructor(
    public readonly kind: AccessProblem["kind"],
    message: string,
  ) {
    super(message);
    this.name = "AccessError";
  }
}

export function describe(error: unknown): string {
  if (error instanceof AccessError) return `${error.kind}: ${error.message}`;
  if (error instanceof Error) return error.message.split("\n")[0] ?? error.message;
  return String(error);
}

/** stdio is the MCP transport. Anything written to stdout corrupts it. */
export function log(scope: string, message: string) {
  process.stderr.write(`[subio-mcp] ${scope}: ${message}\n`);
}
