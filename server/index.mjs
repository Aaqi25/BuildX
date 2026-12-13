import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DIST_DIR = path.resolve(__dirname, '../dist');
const MAX_JSON_BODY_BYTES = 256 * 1024;
const AI_TIMEOUT_MS = 15000;
const DEFAULT_OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_ANTHROPIC_ENDPOINT = 'https://api.anthropic.com/v1/messages';
const DEFAULT_ANTHROPIC_MODEL = 'claude-3-5-haiku-latest';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.ico': 'image/x-icon',
};

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDisallowedHostname(hostname) {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(lower) || /^10\./.test(lower) || /^192\.168\./.test(lower)) {
    return true;
  }
  if (/^169\.254\./.test(lower)) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(lower);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) {
      return true;
    }
  }
  return false;
}

function validateUpstreamEndpoint(rawEndpoint) {
  let parsed;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    return { ok: false, error: 'Invalid AI endpoint URL.' };
  }

  const allowLocal = process.env.ALLOW_LOCAL_AI_ENDPOINTS === 'true';
  if (parsed.protocol !== 'https:' && !(allowLocal && parsed.protocol === 'http:')) {
    return { ok: false, error: 'Custom AI endpoint must use HTTPS.' };
  }

  if (!allowLocal && isDisallowedHostname(parsed.hostname)) {
    return { ok: false, error: 'AI endpoint host is not permitted.' };
  }

  return { ok: true, url: parsed.toString() };
}

function extractOpenAiText(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.choices)) return null;
  const first = payload.choices[0];
  if (!isRecord(first) || !isRecord(first.message)) return null;
  return typeof first.message.content === 'string' ? first.message.content : null;
}

function extractAnthropicText(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.content)) return null;
  const parts = [];
  for (const block of payload.content) {
    if (isRecord(block) && block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text);
    }
  }
  return parts.length > 0 ? parts.join('\n') : null;
}

function extractGenericText(payload) {
  if (typeof payload === 'string') return payload;
  const openAi = extractOpenAiText(payload);
  if (openAi !== null) return openAi;
  const anthropic = extractAnthropicText(payload);
  if (anthropic !== null) return anthropic;
  if (isRecord(payload)) {
    if (typeof payload.text === 'string') return payload.text;
    if (typeof payload.output === 'string') return payload.output;
    if (Array.isArray(payload.items)) return JSON.stringify(payload);
  }
  return null;
}

function getCorsHeaders(req) {
  const configured = (process.env.CORS_ORIGIN || '*').trim();
  const requestOrigin = req.headers.origin;
  let allowOrigin = '*';

  if (configured && configured !== '*') {
    const allowedList = configured
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (typeof requestOrigin === 'string' && allowedList.includes(requestOrigin)) {
      allowOrigin = requestOrigin;
    } else if (allowedList.length > 0) {
      allowOrigin = allowedList[0];
    }
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

function sendJson(req, res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...getCorsHeaders(req),
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw Object.assign(new Error('Request payload too large.'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }

  const rawText = Buffer.concat(chunks).toString('utf8');
  if (!rawText.trim()) {
    throw Object.assign(new Error('Request body is required.'), { statusCode: 400 });
  }

  try {
    return JSON.parse(rawText);
  } catch {
    throw Object.assign(new Error('Invalid JSON payload.'), { statusCode: 400 });
  }
}

async function handleAiEnhance(req, res, fetchImpl) {
  let payload;
  try {
    payload = await readJsonBody(req);
  } catch (err) {
    const status = isRecord(err) && typeof err.statusCode === 'number' ? err.statusCode : 400;
    const message = err instanceof Error ? err.message : 'Invalid request.';
    return sendJson(req, res, status, { error: message });
  }

  if (!isRecord(payload)) {
    return sendJson(req, res, 400, { error: 'Expected a JSON object.' });
  }

  const kind = payload.kind;
  if (kind !== 'openai' && kind !== 'anthropic' && kind !== 'custom') {
    return sendJson(req, res, 400, { error: 'Unsupported AI provider kind.' });
  }

  const systemPrompt = typeof payload.systemPrompt === 'string' ? payload.systemPrompt : '';
  const userPrompt = typeof payload.userPrompt === 'string' ? payload.userPrompt : '';
  if (!systemPrompt.trim() || !userPrompt.trim()) {
    return sendJson(req, res, 400, { error: 'Prompts are required.' });
  }

  const bodyKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
  const envFallbackKey =
    kind === 'anthropic'
      ? (process.env.ANTHROPIC_API_KEY || '').trim()
      : kind === 'openai'
        ? (process.env.OPENAI_API_KEY || '').trim()
        : '';
  const effectiveKey = bodyKey || envFallbackKey;
  if (!effectiveKey) {
    return sendJson(req, res, 400, { error: 'API key is required to run AI enhancement.' });
  }

  const requestedEndpoint = typeof payload.endpoint === 'string' ? payload.endpoint.trim() : '';
  const rawEndpoint =
    kind === 'openai'
      ? requestedEndpoint || DEFAULT_OPENAI_ENDPOINT
      : kind === 'anthropic'
        ? requestedEndpoint || DEFAULT_ANTHROPIC_ENDPOINT
        : requestedEndpoint;

  if (!rawEndpoint) {
    return sendJson(req, res, 400, { error: 'Custom AI provider requires an endpoint URL.' });
  }

  const checked = validateUpstreamEndpoint(rawEndpoint);
  if (!checked.ok) {
    return sendJson(req, res, 400, { error: checked.error });
  }

  const model = typeof payload.model === 'string' ? payload.model.trim() : '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    let headers;
    let body;
    if (kind === 'anthropic') {
      headers = {
        'Content-Type': 'application/json',
        'x-api-key': effectiveKey,
        'anthropic-version': '2023-06-01',
      };
      body = JSON.stringify({
        model: model || DEFAULT_ANTHROPIC_MODEL,
        max_tokens: 1024,
        temperature: 0,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      });
    } else {
      headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${effectiveKey}`,
      };
      body = JSON.stringify({
        model: model || DEFAULT_OPENAI_MODEL,
        temperature: 0,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
    }

    const upstream = await fetchImpl(checked.url, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return sendJson(req, res, 502, {
        error: `AI provider request failed with status ${upstream.status}.`,
      });
    }

    const upstreamJson = await upstream.json();
    const extracted =
      kind === 'openai'
        ? extractOpenAiText(upstreamJson)
        : kind === 'anthropic'
          ? extractAnthropicText(upstreamJson)
          : extractGenericText(upstreamJson);

    if (extracted === null) {
      return sendJson(req, res, 502, {
        error: 'AI provider response did not contain completion text.',
      });
    }

    return sendJson(req, res, 200, { text: extracted });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return sendJson(req, res, isTimeout ? 504 : 502, {
      error: isTimeout ? 'AI provider request timed out.' : 'AI provider request failed.',
    });
  } finally {
    clearTimeout(timer);
  }
}

async function serveStatic(req, res, pathname, distDir) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const resolvedDist = path.resolve(distDir);
  const candidatePath = path.resolve(resolvedDist, relativePath);

  if (!candidatePath.startsWith(resolvedDist + path.sep) && candidatePath !== resolvedDist) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const sendFile = async (filePath) => {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isHashedAsset = filePath.includes(`${path.sep}assets${path.sep}`);
    const cacheControl =
      ext === '.html'
        ? 'no-cache'
        : isHashedAsset
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'SAMEORIGIN',
    });
    if (req.method === 'HEAD') {
      res.end();
    } else {
      res.end(content);
    }
  };

  try {
    const stat = await fs.stat(candidatePath);
    if (stat.isFile()) {
      await sendFile(candidatePath);
      return;
    }
  } catch {
    // Fall through to SPA fallback unless requesting a missing asset file
  }

  if (decodedPath.startsWith('/assets/') || path.extname(decodedPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const indexPath = path.join(resolvedDist, 'index.html');
  try {
    await fs.access(indexPath);
    await sendFile(indexPath);
  } catch {
    sendJson(req, res, 200, {
      ok: true,
      service: 'quotetrail-backend',
      message: 'QuoteTrail backend is running. Run "npm run build" to serve static frontend assets.',
    });
  }
}

/**
 * Creates the QuoteTrail Node HTTP server serving `/api/health`, `/api/ai/enhance`, and `dist/`.
 */
export function createAppServer(options = {}) {
  const distDir = options.distDir ?? DEFAULT_DIST_DIR;
  const fetchImpl = options.fetchImpl ?? fetch;

  return http.createServer(async (req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    const requestUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = requestUrl.pathname;

    if (method === 'OPTIONS' && pathname.startsWith('/api/')) {
      res.writeHead(204, getCorsHeaders(req));
      res.end();
      return;
    }

    if ((method === 'GET' || method === 'HEAD') && (pathname === '/api/health' || pathname === '/healthz')) {
      if (method === 'HEAD') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          ...getCorsHeaders(req),
        });
        res.end();
        return;
      }
      sendJson(req, res, 200, {
        ok: true,
        service: 'quotetrail-backend',
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/ai/enhance') {
      await handleAiEnhance(req, res, fetchImpl);
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(req, res, 404, { error: 'API route not found.' });
      return;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method not allowed');
      return;
    }

    await serveStatic(req, res, pathname, distDir);
  });
}

export function startServer(options = {}) {
  const port = Number(options.port ?? process.env.PORT ?? 3000);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const server = createAppServer(options);
  server.listen(port, host, () => {
    console.log(`QuoteTrail server listening on http://${host}:${port}`);
  });
  return server;
}

const isEntryPoint =
  typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  startServer();
}
