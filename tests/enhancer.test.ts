import { describe, expect, it, vi } from 'vitest';
import { createEnhancer, enhanceWithFallback, type VerifyBriefFn } from '../src/ai/enhancer';
import { AI_REJECTED_NOTICE, AI_SYSTEM_PROMPT } from '../src/ai/prompt';
import { createAiProvider, type AiProviderAdapter } from '../src/ai/providers';
import type { Brief } from '../src/engine/types';

function makeBaseBrief(raw = 'Build a modern website quickly with custom animations.'): Brief {
  return {
    id: 'brief-base',
    name: 'Test Project',
    raw,
    replyHistory: [],
    items: [
      {
        id: 'confirmed-website',
        kind: 'confirmed',
        label: 'website',
        quote: 'website',
        span: [15, 22],
        status: 'settled',
        priority: 0,
      },
      {
        id: 'missing-deadline',
        kind: 'missing',
        label: 'Deadline',
        question: 'What is the date you need this delivered, and is it fixed?',
        answerType: 'date',
        status: 'open',
        priority: 105,
      },
    ],
    deliverables: [{ id: 'del-website', text: 'website', tbc: false }],
    snapshots: [],
    createdAt: '2026-12-12T10:00:00Z',
    updatedAt: '2026-12-12T10:00:00Z',
  };
}

const strictTestVerifier: VerifyBriefFn = (brief) => {
  const dropped: string[] = [];
  const items = brief.items.filter((item) => {
    if (item.quote === undefined && item.span === undefined) {
      return true;
    }
    if (item.quote === undefined || item.span === undefined) {
      dropped.push(item.id);
      return false;
    }
    const [start, end] = item.span;
    if (brief.raw.slice(start, end) !== item.quote) {
      dropped.push(item.id);
      return false;
    }
    return true;
  });
  return {
    brief: { ...brief, items },
    dropped,
  };
};

describe('ai/prompt', () => {
  it('stores the exact Section 10 prompt', () => {
    expect(AI_SYSTEM_PROMPT).toBe(
      'You are given a client request. Return only JSON. Add items only with an exact verbatim quote from the request. Never add requirements, prices, times or technologies. Every item needs a question.',
    );
  });
});

describe('ai/providers', () => {
  it('makes zero network calls until invoked and keeps API key out of errors', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"items":[]}' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = createAiProvider(
      {
        kind: 'openai',
        apiKey: 'sk-secret-key-do-not-leak',
      },
      fetchMock,
    );

    expect(fetchMock).not.toHaveBeenCalled();

    const output = await provider.complete({
      systemPrompt: AI_SYSTEM_PROMPT,
      userPrompt: 'test',
    });
    expect(output).toBe('{"items":[]}');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Unauthorized', { status: 401 }));
    const failingProvider = createAiProvider(
      { kind: 'anthropic', apiKey: 'sk-ant-secret-999' },
      failingFetch,
    );
    await expect(failingProvider.complete({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      'status 401',
    );

    try {
      await failingProvider.complete({ systemPrompt: 's', userPrompt: 'u' });
    } catch (err) {
      expect(String(err)).not.toContain('sk-ant-secret-999');
    }
  });
});

describe('ai/enhancer', () => {
  it('accepts valid AI unclear items with exact verbatim quotes and refines existing missing questions', async () => {
    const raw = 'Build a modern website quickly with custom animations.';
    const base = makeBaseBrief(raw);
    const fakeProvider: AiProviderAdapter = {
      kind: 'custom',
      complete: vi.fn().mockResolvedValue(
        JSON.stringify({
          items: [
            {
              kind: 'unclear',
              label: 'custom animations',
              quote: 'custom animations',
              reason: 'Animation scope and complexity are undefined',
              readings: ['Subtle hover transitions', 'Interactive scroll animations'],
              question: 'Which specific elements should be animated?',
            },
            {
              id: 'missing-deadline',
              kind: 'missing',
              label: 'Deadline',
              question: 'Which exact launch date are you targeting, and is it fixed?',
            },
          ],
        }),
      ),
    };

    const result = await enhanceWithFallback(raw, base, fakeProvider, strictTestVerifier);
    expect(result.usedAi).toBe(true);
    expect(result.notice).toBeNull();
    expect(result.brief.items.some((i) => i.quote === 'custom animations')).toBe(true);
    const deadline = result.brief.items.find((i) => i.id === 'missing-deadline');
    expect(deadline?.question).toBe('Which exact launch date are you targeting, and is it fixed?');
  });

  it('rejects a tampered quote from a fake provider and falls back to base', async () => {
    const raw = 'Build a modern website quickly with custom animations.';
    const base = makeBaseBrief(raw);
    const tamperedProvider: AiProviderAdapter = {
      kind: 'openai',
      complete: vi.fn().mockResolvedValue(
        JSON.stringify({
          items: [
            {
              kind: 'unclear',
              label: 'e-commerce checkout',
              quote: 'full e-commerce checkout',
              span: [0, 24],
              reason: 'Invented quote not in raw input',
              question: 'How many products?',
            },
          ],
        }),
      ),
    };

    const notices: string[] = [];
    const enhancer = createEnhancer({
      provider: tamperedProvider,
      verifyFn: strictTestVerifier,
      onNotice: (n) => notices.push(n),
    });

    const enhanced = await enhancer.enhance(raw, base);
    expect(enhanced).toEqual(base);
    expect(notices).toEqual([AI_REJECTED_NOTICE]);
  });

  it('rejects missing quotes, unverified confirmed items, I3 price/time numbers, and network errors', async () => {
    const raw = 'Build a modern website quickly.';
    const base = makeBaseBrief(raw);

    const badPayloads = [
      // Missing quote on unclear item
      JSON.stringify({
        items: [{ kind: 'unclear', label: 'vague', question: 'What do you mean?' }],
      }),
      // Confirmed item without verified quote
      JSON.stringify({
        items: [{ kind: 'confirmed', label: 'blog', question: 'Confirmed blog?' }],
      }),
      // I3 violation: invented price/time not in raw
      JSON.stringify({
        items: [
          {
            kind: 'unclear',
            label: 'modern',
            quote: 'modern',
            readings: ['Template look ($500)', 'Custom look (10 days)'],
            question: 'What style do you prefer?',
          },
        ],
      }),
      // Malformed JSON
      'not json at all',
    ];

    for (const payload of badPayloads) {
      const provider: AiProviderAdapter = {
        kind: 'custom',
        complete: vi.fn().mockResolvedValue(payload),
      };
      const res = await enhanceWithFallback(raw, base, provider, strictTestVerifier);
      expect(res.usedAi).toBe(false);
      expect(res.brief).toEqual(base);
      expect(res.notice).toBe(AI_REJECTED_NOTICE);
    }

    const throwingProvider: AiProviderAdapter = {
      kind: 'custom',
      complete: vi.fn().mockRejectedValue(new Error('Network timeout')),
    };
    const errRes = await enhanceWithFallback(raw, base, throwingProvider, strictTestVerifier);
    expect(errRes.usedAi).toBe(false);
    expect(errRes.brief).toEqual(base);
    expect(errRes.notice).toBe(AI_REJECTED_NOTICE);
  });

  it('discards AI output when verifyFn drops an item', async () => {
    const raw = 'Build a modern website quickly.';
    const base = makeBaseBrief(raw);
    const provider: AiProviderAdapter = {
      kind: 'openai',
      complete: vi.fn().mockResolvedValue(
        JSON.stringify({
          items: [
            {
              kind: 'unclear',
              label: 'modern',
              quote: 'modern',
              question: 'Can you share 2 reference sites?',
            },
          ],
        }),
      ),
    };
    const rejectingVerifyFn: VerifyBriefFn = (b) => ({
      brief: b,
      dropped: ['forced-drop-id'],
    });

    const res = await enhanceWithFallback(raw, base, provider, rejectingVerifyFn);
    expect(res.usedAi).toBe(false);
    expect(res.brief).toEqual(base);
    expect(res.notice).toBe(AI_REJECTED_NOTICE);
  });
});
