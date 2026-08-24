import { z } from 'zod';

const configSchema = z.object({
  token: z.string().trim().min(20, 'SUBIO_MCP_TOKEN is missing or too short'),
  apiUrl: z.string().url(),
});

export type SubioMcpClientConfig = z.infer<typeof configSchema>;

export class SubioMcpApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'SubioMcpApiError';
  }
}

export class SubioMcpClient {
  readonly config: SubioMcpClientConfig;

  constructor(input: SubioMcpClientConfig, private readonly fetcher: typeof fetch = fetch) {
    this.config = configSchema.parse(input);
    assertSecureApiUrl(this.config.apiUrl);
  }

  listBubbles(input: { limit?: number | undefined; offset?: number | undefined }) {
    const query = new URLSearchParams({
      limit: String(input.limit ?? 30),
      offset: String(input.offset ?? 0),
    });
    return this.request(`/bubbles?${query}`);
  }

  bubbleDetails(bubbleId: string) {
    return this.request(`/bubbles/${encodeURIComponent(bubbleId)}`);
  }

  listOpportunities(input: { limit?: number | undefined }) {
    const query = new URLSearchParams({ limit: String(input.limit ?? 10) });
    return this.request(`/opportunities?${query}`);
  }

  generateContent(input: { opportunity_id: string; platform: 'x' | 'linkedin' }) {
    return this.request('/content/generate', { method: 'POST', body: JSON.stringify(input) });
  }

  workspaceProfile() {
    return this.request('/profile');
  }

  health() {
    return this.requestAbsolute('/health/live');
  }

  private request(path: string, init?: RequestInit) {
    return this.requestAbsolute(`/v1/mcp${path}`, init);
  }

  private async requestAbsolute(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.config.apiUrl.replace(/\/$/, '')}${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${this.config.token}`,
          'content-type': 'application/json',
          accept: 'application/json',
          ...init.headers,
        },
        signal: init.signal ?? AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw new SubioMcpApiError(
        'API_UNREACHABLE',
        error instanceof Error ? `Could not reach the Subio API: ${error.message}` : 'Could not reach the Subio API',
      );
    }

    const text = await response.text();
    const payload = parseJson(text);
    if (!response.ok) {
      const error = isRecord(payload) && isRecord(payload.error) ? payload.error : undefined;
      const code = typeof error?.code === 'string'
        ? error.code
        : response.status === 401 || response.status === 403
          ? 'AUTHENTICATION_FAILED'
          : 'API_ERROR';
      const message = typeof error?.message === 'string'
        ? error.message
        : typeof payload === 'object' && payload !== null && 'detail' in payload && typeof (payload as { detail: unknown }).detail === 'string'
          ? (payload as { detail: string }).detail
          : `Subio API returned HTTP ${response.status}`;
      throw new SubioMcpApiError(code, message, response.status);
    }

    if (!isRecord(payload)) {
      throw new SubioMcpApiError('INVALID_API_RESPONSE', 'Subio API returned an invalid JSON response.');
    }
    return payload;
  }
}

export function configFromEnv(env: NodeJS.ProcessEnv = process.env): SubioMcpClientConfig {
  const token = env.SUBIO_MCP_TOKEN;
  if (!token) {
    throw new SubioMcpApiError(
      'CONFIG_REQUIRED',
      'Get an MCP token at https://subio.space (Connections > MCP), then set SUBIO_MCP_TOKEN.',
    );
  }
  return configSchema.parse({
    token,
    apiUrl: env.SUBIO_API_URL ?? 'https://api.subio.space',
  });
}

function assertSecureApiUrl(value: string) {
  const url = new URL(value);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1';
  if (url.protocol !== 'https:' && !local) {
    throw new SubioMcpApiError('INSECURE_API_URL', 'SUBIO_API_URL must use HTTPS unless it points to localhost.');
  }
}

function parseJson(value: string): unknown {
  if (!value) return {};
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
