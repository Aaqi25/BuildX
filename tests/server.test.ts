import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAiProvider, resolveApiBaseUrl } from '../src/ai/providers';
// @ts-expect-error ESM server module tested via Vitest
import { createAppServer } from '../server/index.mjs';

describe('Render backend & proxy configuration', () => {
  const activeServers: Array<{ close: (cb: () => void) => void }> = [];

  afterEach(async () => {
    for (const server of activeServers.splice(0)) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('normalizes VITE_API_HOST / VITE_API_BASE_URL values cleanly', () => {
    expect(resolveApiBaseUrl('quotetrail-api.onrender.com')).toBe(
      'https://quotetrail-api.onrender.com',
    );
    expect(resolveApiBaseUrl('https://quotetrail-api.onrender.com/')).toBe(
      'https://quotetrail-api.onrender.com',
    );
    expect(resolveApiBaseUrl('localhost:3000')).toBe('http://localhost:3000');
    expect(resolveApiBaseUrl('')).toBe('');
  });

  it('routes AI completion through proxyUrl when configured', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ text: '{"items":[]}' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const provider = createAiProvider(
      {
        kind: 'anthropic',
        apiKey: 'sk-ant-proxy-test',
        proxyUrl: 'https://quotetrail-api.onrender.com/api/ai/enhance',
      },
      fetchMock,
    );

    const result = await provider.complete({
      systemPrompt: 'sys',
      userPrompt: 'usr',
    });

    expect(result).toBe('{"items":[]}');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://quotetrail-api.onrender.com/api/ai/enhance');
  });

  it('serves /api/health, CORS preflight, and /api/ai/enhance proxy with SSRF guard', async () => {
    const upstreamMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"items":[]}' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const server = createAppServer({ distDir: '__nonexistent_dist__', fetchImpl: upstreamMock });
    activeServers.push(server);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; service: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.service).toBe('quotetrail-backend');

    const preflightRes = await fetch(`${baseUrl}/api/ai/enhance`, { method: 'OPTIONS' });
    expect(preflightRes.status).toBe(204);
    expect(preflightRes.headers.get('access-control-allow-origin')).toBe('*');

    const blockedSsrfRes = await fetch(`${baseUrl}/api/ai/enhance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'custom',
        apiKey: 'sk-test',
        endpoint: 'http://169.254.169.254/latest/meta-data',
        systemPrompt: 'sys',
        userPrompt: 'usr',
      }),
    });
    expect(blockedSsrfRes.status).toBe(400);

    const enhanceRes = await fetch(`${baseUrl}/api/ai/enhance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'openai',
        apiKey: 'sk-test-secret',
        systemPrompt: 'sys',
        userPrompt: 'usr',
      }),
    });
    expect(enhanceRes.status).toBe(200);
    const enhanceJson = (await enhanceRes.json()) as { text: string };
    expect(enhanceJson.text).toBe('{"items":[]}');

    const missingApiRes = await fetch(`${baseUrl}/api/unknown`);
    expect(missingApiRes.status).toBe(404);
  });
});
