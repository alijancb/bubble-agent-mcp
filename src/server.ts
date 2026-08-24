import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { SubioMcpApiError, SubioMcpClient } from './client.js';

export function createSubioMcpServer(client: SubioMcpClient) {
  const server = new McpServer(
    { name: 'subio-mcp', version: '0.2.0' },
    { capabilities: { tools: {}, resources: {} } },
  );

  server.registerTool(
    'get_bubbles',
    {
      title: "Get today's Bubbles",
      description: 'Return this workspace\'s Bubbles, ranked by how relevant they are to it.',
      inputSchema: z.object({
        limit: z.number().int().min(1).max(100).default(30),
        offset: z.number().int().min(0).default(0),
      }),
      annotations: { readOnlyHint: true },
    },
    async (input) => toolResult(() => client.listBubbles(input)),
  );

  server.registerTool(
    'get_bubble_details',
    {
      title: 'Explain a Bubble',
      description: 'Explain why a Bubble is growing and return its timeline, pain points, and verified sources.',
      inputSchema: z.object({ bubble_id: z.string().trim().min(1).max(200) }),
      annotations: { readOnlyHint: true },
    },
    async ({ bubble_id }) => toolResult(() => client.bubbleDetails(bubble_id)),
  );

  server.registerTool(
    'list_opportunities',
    {
      title: 'List Bubble opportunities',
      description:
        "List this workspace's generated opportunities - Subio's verdict on which Bubbles are worth acting on. " +
        'An opportunity_id from here is what generate_content needs.',
      inputSchema: z.object({
        limit: z.number().int().min(1).max(50).default(10),
      }),
      annotations: { readOnlyHint: true },
    },
    async (input) => toolResult(() => client.listOpportunities(input)),
  );

  server.registerTool(
    'generate_content',
    {
      title: 'Draft content from an opportunity',
      description:
        'Generate an evidence-based content draft from a workspace opportunity. This tool never publishes automatically.',
      inputSchema: z.object({
        opportunity_id: z.string().trim().min(1).max(200),
        platform: z.enum(['x', 'linkedin']).default('x'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (input) => toolResult(() => client.generateContent(input)),
  );

  server.registerResource(
    'workspace-profile',
    'subio://workspace/profile',
    {
      title: 'Subio workspace profile',
      description: 'Non-sensitive company, market, and audience context used to personalize Bubble results.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const profile = await client.workspaceProfile();
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(profile, null, 2) }] };
    },
  );

  return server;
}

async function toolResult(run: () => Promise<Record<string, unknown>>) {
  try {
    const output = await run();
    return {
      content: [{ type: 'text' as const, text: readable(output) }],
      structuredContent: output,
    };
  } catch (error) {
    const normalized = normalizeError(error);
    return {
      isError: true,
      content: [{ type: 'text' as const, text: `${normalized.code}: ${normalized.message}` }],
      structuredContent: { error: normalized },
    };
  }
}

function normalizeError(error: unknown) {
  if (error instanceof SubioMcpApiError) {
    return { code: error.code, message: error.message, ...(error.status ? { status: error.status } : {}) };
  }
  return { code: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Unexpected Subio MCP error' };
}

function readable(output: Record<string, unknown>) {
  const items = Array.isArray(output.items) ? output.items : undefined;
  if (!items) return JSON.stringify(output, null, 2);
  if (!items.length) return 'Nothing matched this request.';
  return items.map((item, index) => {
    const row = item as Record<string, unknown>;
    const title = row.name ?? row.bubble_name ?? 'Untitled';
    const summary = row.summary ?? row.bubble_summary ?? row.why_relevant ?? '';
    return `${index + 1}. ${title}\n   ${summary}`;
  }).join('\n\n');
}
