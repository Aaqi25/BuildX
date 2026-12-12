import { describe, expect, it } from 'vitest';
import { analyze, verifyBrief, verifyQuote } from '../src/engine/index.ts';
import type { Brief } from '../src/engine/types.ts';

describe('verifyQuote', () => {
  it('returns true only when span slices exact quote', () => {
    const raw = 'Build a modern website quickly.';
    expect(verifyQuote(raw, 'modern', [8, 14])).toBe(true);
    expect(verifyQuote(raw, 'Modern', [8, 14])).toBe(false);
    expect(verifyQuote(raw, 'modern', [8, 15])).toBe(false);
    expect(verifyQuote(raw, '', [8, 8])).toBe(false);
    expect(verifyQuote(raw, 'modern', [-1, 5])).toBe(false);
    expect(verifyQuote(raw, 'modern', [0, 999])).toBe(false);
  });
});

describe('verifyBrief', () => {
  it('keeps all valid items on a generated brief', () => {
    const brief = analyze('Build a modern website quickly.');
    const result = verifyBrief(brief);
    expect(result.dropped).toEqual([]);
    expect(result.brief.items).toHaveLength(brief.items.length);
  });

  it('drops items with tampered quote or tampered span', () => {
    const base = analyze('Build a modern website quickly.');
    const tampered: Brief = {
      ...base,
      items: base.items.map((item) => {
        if (item.label === 'modern') {
          return { ...item, quote: 'contemporary' };
        }
        if (item.label === 'website') {
          return { ...item, span: [0, 5] };
        }
        return item;
      }),
    };

    const { brief, dropped } = verifyBrief(tampered);
    expect(dropped).toHaveLength(2);
    expect(brief.items.find((i) => i.label === 'modern')).toBeUndefined();
    expect(brief.items.find((i) => i.label === 'website')).toBeUndefined();
    // Deliverable sourced from dropped confirmed item is also removed
    expect(brief.deliverables.find((d) => d.text === 'website')).toBeUndefined();
  });

  it('drops non-manual confirmed or unclear items missing quote/span', () => {
    const base = analyze('website');
    const fabricated: Brief = {
      ...base,
      items: [
        ...base.items,
        {
          id: 'fake-confirmed',
          kind: 'confirmed',
          label: 'blog',
          status: 'settled',
          priority: 0,
        },
        {
          id: 'manual-question',
          kind: 'missing',
          label: 'Custom question',
          question: 'Do you have hosting?',
          status: 'open',
          manual: true,
          priority: 0,
        },
      ],
    };

    const { brief, dropped } = verifyBrief(fabricated);
    expect(dropped).toContain('fake-confirmed');
    expect(brief.items.find((i) => i.id === 'fake-confirmed')).toBeUndefined();
    expect(brief.items.find((i) => i.id === 'manual-question')).toBeDefined();
  });

  it('strips tampered reply answers against replyHistory', () => {
    const base = analyze('Build a modern website quickly.');
    const withBadAnswer: Brief = {
      ...base,
      replyHistory: [{ at: '2026-12-12T00:00:00Z', text: 'By 20 February.' }],
      items: base.items.map((item) =>
        item.label === 'Deadline'
          ? {
              ...item,
              status: 'settled',
              answer: { text: 'By 15 March', span: [0, 14], replyIndex: 0 },
            }
          : item,
      ),
    };

    const { brief, dropped } = verifyBrief(withBadAnswer);
    const deadline = brief.items.find((i) => i.label === 'Deadline');
    expect(dropped).toContain(`${deadline?.id}:answer`);
    expect(deadline?.answer).toBeUndefined();
    expect(deadline?.status).toBe('open');
  });
});
