import { isRecord } from '../storage/migrate';

export type AiProviderKind = 'openai' | 'anthropic' | 'custom';

export interface AiProviderConfig {
  kind: AiProviderKind;
  apiKey: string;
  endpoint?: string;
  model?: string;
  timeoutMs?: number;
  proxyUrl?: string;
}

/**
 * Normalizes a backend host or URL env value into an origin/base URL without a trailing slash.
 */
export function resolveApiBaseUrl(rawValue?: string): string {
  const trimmed = (rawValue ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const isLocalHost =
    trimmed.startsWith('localhost') ||
    trimmed.startsWith('127.0.0.1') ||
    trimmed.startsWith('[::1]');
  return `${isLocalHost ? 'http' : 'https'}://${trimmed}`;
}

/**
 * Resolves the optional Render backend AI proxy URL when configured via Vite env or Render host.
 */
export function resolveAiProxyUrl(): string | undefined {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const base = resolveApiBaseUrl(env?.VITE_API_BASE_URL || env?.VITE_API_HOST);
  if (base) {
    return `${base}/api/ai/enhance`;
  }
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.onrender.com')) {
    return '/api/ai/enhance';
  }
  return undefined;
}

export interface AiCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
}

export interface AiProviderAdapter {
  readonly kind: AiProviderKind;
  complete(request: AiCompletionRequest): Promise<string>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_ANTHROPIC_ENDPOINT = 'https://api.anthropic.com/v1/messages';
const DEFAULT_ANTHROPIC_MODEL = 'claude-3-5-haiku-latest';

function resolveEndpoint(config: AiProviderConfig): string {
  if (config.kind === 'openai') {
    return config.endpoint?.trim() || DEFAULT_OPENAI_ENDPOINT;
  }
  if (config.kind === 'anthropic') {
    return config.endpoint?.trim() || DEFAULT_ANTHROPIC_ENDPOINT;
  }
  const customEndpoint = config.endpoint?.trim();
  if (!customEndpoint) {
    throw new Error('Custom AI provider requires an endpoint URL.');
  }
  return customEndpoint;
}

function extractOpenAiText(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.choices)) {
    return null;
  }
  const firstChoice = payload.choices[0];
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
    return null;
  }
  const content = firstChoice.message.content;
  return typeof content === 'string' ? content : null;
}

function extractAnthropicText(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.content)) {
    return null;
  }
  const parts: string[] = [];
  for (const block of payload.content) {
    if (isRecord(block) && block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text);
    }
  }
  return parts.length > 0 ? parts.join('\n') : null;
}

function extractGenericText(payload: unknown): string | null {
  if (typeof payload === 'string') {
    return payload;
  }
  const openAi = extractOpenAiText(payload);
  if (openAi !== null) {
    return openAi;
  }
  const anthropic = extractAnthropicText(payload);
  if (anthropic !== null) {
    return anthropic;
  }
  if (isRecord(payload)) {
    if (typeof payload.text === 'string') {
      return payload.text;
    }
    if (typeof payload.output === 'string') {
      return payload.output;
    }
    if (Array.isArray(payload.items)) {
      return JSON.stringify(payload);
    }
  }
  return null;
}

/**
 * Creates a provider-agnostic AI completion adapter.
 * Keeps the API key strictly in closure memory (never stored or logged) and makes zero calls until invoked.
 */
export function createAiProvider(
  config: AiProviderConfig,
  fetchImpl?: FetchLike,
): AiProviderAdapter {
  // Capture key in closure memory only; never persist or include in errors.
  const apiKey = config.apiKey;
  const kind = config.kind;
  const timeoutMs =
    typeof config.timeoutMs === 'number' && config.timeoutMs > 0
      ? config.timeoutMs
      : DEFAULT_TIMEOUT_MS;

  return {
    kind,
    async complete(request: AiCompletionRequest): Promise<string> {
      if (!apiKey || apiKey.trim().length === 0) {
        throw new Error('API key is required to run AI enhancement.');
      }

      const fetchFn: FetchLike = fetchImpl ?? fetch;
      const proxyUrl = config.proxyUrl?.trim();
      const endpoint = proxyUrl ? '' : resolveEndpoint(config);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        if (proxyUrl) {
          if (kind === 'custom' && !config.endpoint?.trim()) {
            throw new Error('Custom AI provider requires an endpoint URL.');
          }
          const proxyResponse = await fetchFn(proxyUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              kind,
              apiKey,
              endpoint: config.endpoint?.trim() || undefined,
              model: config.model?.trim() || undefined,
              systemPrompt: request.systemPrompt,
              userPrompt: request.userPrompt,
            }),
            signal: controller.signal,
          });

          if (!proxyResponse.ok) {
            throw new Error(`AI provider request failed with status ${proxyResponse.status}.`);
          }

          const proxyJson: unknown = await proxyResponse.json();
          const extracted = extractGenericText(proxyJson);
          if (extracted === null) {
            throw new Error('AI provider response did not contain completion text.');
          }
          return extracted;
        }

        let headers: Record<string, string>;
        let body: string;

        if (kind === 'anthropic') {
          headers = {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          };
          body = JSON.stringify({
            model: config.model?.trim() || DEFAULT_ANTHROPIC_MODEL,
            max_tokens: 1024,
            temperature: 0,
            system: request.systemPrompt,
            messages: [{ role: 'user', content: request.userPrompt }],
          });
        } else {
          headers = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          };
          body = JSON.stringify({
            model: config.model?.trim() || DEFAULT_OPENAI_MODEL,
            temperature: 0,
            messages: [
              { role: 'system', content: request.systemPrompt },
              { role: 'user', content: request.userPrompt },
            ],
          });
        }

        const response = await fetchFn(endpoint, {
          method: 'POST',
          headers,
          body,
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`AI provider request failed with status ${response.status}.`);
        }

        const json: unknown = await response.json();
        const extracted =
          kind === 'openai'
            ? extractOpenAiText(json)
            : kind === 'anthropic'
              ? extractAnthropicText(json)
              : extractGenericText(json);

        if (extracted === null) {
          throw new Error('AI provider response did not contain completion text.');
        }

        return extracted;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
