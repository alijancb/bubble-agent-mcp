import assert from 'node:assert/strict';
import test from 'node:test';
import { SubioMcpApiError, SubioMcpClient, configFromEnv } from '../src/client.js';

const config = {
  token: 'test_mcp_token_123456789012',
  apiUrl: 'https://api.example.com',
};

test('listBubbles calls the workspace-scoped MCP endpoint', async () => {
  let request: Request | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    request = new Request(input, init);
    return Response.json({ items: [], total: 0 });
  };
  const client = new SubioMcpClient(config, fetcher);

  await client.listBubbles({ limit: 5, offset: 0 });

  assert.ok(request);
  assert.equal(request.url, 'https://api.example.com/v1/mcp/bubbles?limit=5&offset=0');
  assert.equal(request.headers.get('authorization'), 'Bearer test_mcp_token_123456789012');
});

test('generateContent posts to content/generate with the opportunity id', async () => {
  let request: Request | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    request = new Request(input, init);
    return Response.json({ id: 'draft-1' });
  };
  const client = new SubioMcpClient(config, fetcher);

  await client.generateContent({ opportunity_id: 'opp-1', platform: 'x' });

  assert.ok(request);
  assert.equal(request.url, 'https://api.example.com/v1/mcp/content/generate');
  assert.equal(request.method, 'POST');
});

test('remote API URLs must use HTTPS', () => {
  assert.throws(
    () => new SubioMcpClient({ ...config, apiUrl: 'http://api.example.com' }),
    (error: unknown) => error instanceof SubioMcpApiError && error.code === 'INSECURE_API_URL',
  );
});

test('localhost HTTP remains available for development', () => {
  assert.doesNotThrow(() => new SubioMcpClient({ ...config, apiUrl: 'http://localhost:8000' }));
});

test('API errors are normalized without exposing the token', async () => {
  const fetcher: typeof fetch = async () => Response.json({ detail: 'the MCP access token is invalid or revoked' }, { status: 401 });
  const client = new SubioMcpClient(config, fetcher);

  await assert.rejects(
    () => client.listBubbles({}),
    (error: unknown) => {
      assert.ok(error instanceof SubioMcpApiError);
      assert.equal(error.code, 'AUTHENTICATION_FAILED');
      assert.equal(error.status, 401);
      assert.equal(error.message, 'the MCP access token is invalid or revoked');
      assert.equal(error.message.includes(config.token), false);
      return true;
    },
  );
});

test('environment configuration supports the public variable names', () => {
  assert.deepEqual(configFromEnv({
    SUBIO_MCP_TOKEN: 'test_mcp_token_123456789012',
  }), {
    token: 'test_mcp_token_123456789012',
    apiUrl: 'https://api.subio.space',
  });
});
