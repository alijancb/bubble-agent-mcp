/**
 * Manual end-to-end check against the real sites. Not in CI - it opens a browser
 * window and reads X and LinkedIn, which is exactly what CI should not do.
 *
 * Usage: npm run build && node scripts/live.mjs
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const server = resolve(dirname(fileURLToPath(import.meta.url)), "../dist/server.js");
const client = new Client({ name: "live", version: "0" });
await client.connect(
  new StdioClientTransport({
    command: "node",
    args: [server],
    // A short idle window so the auto-close is observable in one run.
    env: { ...process.env, SUBIO_MCP_IDLE_MS: "8000" },
  }),
);

const call = async (name, args) => {
  const response = await client.callTool({ name, arguments: args });
  return response.isError ? { error: response.content[0].text } : JSON.parse(response.content[0].text);
};

// Two accounts, one of which does not exist: the run must keep the good one and
// name the bad one rather than reporting a quiet week for both.
const posts = await call("x_account_posts", {
  handles: ["naval", "paulg", "definitely-not-a-real-handle-xyz"],
  limit: 2,
});
console.log("x notes:", posts.notes);
console.log("x partial:", posts.partial);
for (const item of posts.items) {
  console.log(`  ${item.via} ${item.publishedAt} ${JSON.stringify(item.engagement)}`);
}

console.log("linkedin:", await call("linkedin_page", { slug: "stripe", kind: "company" }));
console.log("status after scan:", await call("browser_status", {}));

await new Promise((done) => setTimeout(done, 11_000));
console.log("status after idling:", await call("browser_status", {}));

await client.close();
