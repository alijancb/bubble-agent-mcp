#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { SubioMcpClient, configFromEnv } from './client.js';
import { createSubioMcpServer } from './server.js';

const command = process.argv[2];
const credentialsUrl = 'https://subio.space?source=cli';

if (command === '--help' || command === 'help') {
  process.stdout.write(`Subio MCP\n\nUsage:\n  npx -y subio-mcp\n  npx -y subio-mcp doctor\n\nEnvironment:\n  SUBIO_MCP_TOKEN   Workspace MCP access token, from Subio > Connections > MCP\n  SUBIO_API_URL     Optional API URL (default: https://api.subio.space)\n\nGet a token:\n  ${credentialsUrl}\n`);
  process.exit(0);
}

if (!process.env.SUBIO_MCP_TOKEN) {
  if (process.stdin.isTTY && process.stderr.isTTY) openBrowser(credentialsUrl);
  process.stderr.write(
    `[subio-mcp] Sign in at ${credentialsUrl}\n`
    + '[subio-mcp] Under Connections, create an MCP token, add it to your MCP client as SUBIO_MCP_TOKEN, then run this command again.\n',
  );
  process.exit(1);
}

try {
  const client = new SubioMcpClient(configFromEnv());

  if (command === 'doctor') {
    await client.health();
    process.stdout.write('Subio API: ready\nMCP token: configured\n');
    process.exit(0);
  }

  const handle = serveStdio(
    () => createSubioMcpServer(client),
    { onerror: (error) => console.error(`[subio-mcp] ${error.message}`) },
  );

  const shutdown = async () => {
    await handle.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
} catch (error) {
  console.error(`[subio-mcp] ${error instanceof Error ? error.message : 'Startup failed'}`);
  process.exit(1);
}

function openBrowser(url: string) {
  const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  const child = spawn(command, args, { detached: true, stdio: 'ignore' });
  child.on('error', () => undefined);
  child.unref();
}
