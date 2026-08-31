/**
 * Smoke test: start the built server over stdio the way a client does, list its
 * tools, and run the two that need no browser. Catches a broken build, a bad
 * tool schema, or anything written to stdout - all of which look like a silent
 * hang from inside Claude Code.
 *
 * Usage: npm run build && node scripts/probe.mjs
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const server = resolve(dirname(fileURLToPath(import.meta.url)), "../dist/server.js");
const client = new Client({ name: "probe", version: "0" });
await client.connect(new StdioClientTransport({ command: "node", args: [server] }));

const { tools } = await client.listTools();
console.log("tools:", tools.map((tool) => tool.name).join(", "));

const status = await client.callTool({ name: "browser_status", arguments: {} });
console.log("status:", status.content[0].text);

const search = await client.callTool({
  name: "discussion_search",
  arguments: { query: "founder onboarding", sources: ["hackernews", "reddit"], limit: 3 },
});
const result = JSON.parse(search.content[0].text);
console.log("notes:", result.notes);
console.log("first item:", JSON.stringify(result.items[0], null, 2));

await client.close();
