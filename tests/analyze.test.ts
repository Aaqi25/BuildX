import { describe, expect, it } from 'vitest';
import { analyze, DEFAULT_LEXICON } from '../src/engine/analyze';

describe('analyze engine (Phase 1 & Demo regressions)', () => {
  it('produces exact expected structure for Demo Input 1: "Build a modern website quickly."', () => {
    const raw = 'Build a modern website quickly.';
    const brief = analyze(raw, DEFAULT_LEXICON, { now: '2026-12-12T00:00:00.000Z' });

    const confirmed = brief.items.filter((i) => i.kind === 'confirmed');
    const unclear = brief.items.filter((i) => i.kind === 'unclear');
    const missing = brief.items.filter((i) => i.kind === 'missing');
    const questions = brief.items.filter(
      (i) => (i.kind === 'unclear' || i.kind === 'missing') && Boolean(i.question),
    );

    expect(confirmed).toHaveLength(1);
    expect(confirmed[0]?.quote).toBe('website');
    expect(confirmed[0]?.span).toEqual([15, 22]);

    expect(unclear.map((u) => u.quote)).toEqual(expect.arrayContaining(['modern', 'quickly']));
    expect(unclear).toHaveLength(2);

    expect(missing.map((m) => m.label)).toEqual([
      'Deadline',
      'Pages',
      'Content owner',
      'Definition of done',
    ]);

    expect(brief.deliverables.map((d) => d.text)).toEqual([
      'website',
      'Pages: TBC',
      'Features: TBC',
      'Content: TBC',
    ]);
    expect(brief.deliverables[0]?.tbc).toBe(false);
    expect(brief.deliverables.slice(1).every((d) => d.tbc)).toBe(true);

    expect(questions).toHaveLength(6);
  });

  it('matches "online store" without duplicating "store" in Demo Input 2', () => {
    const raw = 'I need a simple online store like Amazon, ASAP.';
    const brief = analyze(raw, DEFAULT_LEXICON);

    const confirmedQuotes = brief.items.filter((i) => i.kind === 'confirmed').map((i) => i.quote);
    const unclearQuotes = brief.items.filter((i) => i.kind === 'unclear').map((i) => i.quote);
    const missingLabels = brief.items.filter((i) => i.kind === 'missing').map((i) => i.label);

    expect(confirmedQuotes).toEqual(['online store']);
    expect(unclearQuotes).toEqual(expect.arrayContaining(['simple', 'like Amazon', 'ASAP']));
    expect(unclearQuotes).toHaveLength(3);
    expect(missingLabels).toEqual(['Deadline', 'Pages', 'Content owner', 'Definition of done']);
  });

  it('confirms Pages, Deadline, Content owner and leaves only Definition of done missing in Demo Input 3', () => {
    const raw =
      "Hi! We want a 3-page site for our bakery, launch by 15 January. I'll send the photos and text.";
    const brief = analyze(raw, DEFAULT_LEXICON);

    const confirmed = brief.items.filter((i) => i.kind === 'confirmed');
    const unclear = brief.items.filter((i) => i.kind === 'unclear');
    const missing = brief.items.filter((i) => i.kind === 'missing');

    expect(unclear).toHaveLength(0);
    expect(missing.map((m) => m.label)).toEqual(['Definition of done']);

    expect(confirmed.find((c) => c.label === 'Pages')?.quote).toBe('3-page');
    expect(confirmed.find((c) => c.label === 'Deadline')?.quote).toBe('by 15 January');
    expect(confirmed.find((c) => c.label === 'Content owner')?.quote).toBe(
      "I'll send the photos and text",
    );
  });

  it('merges duplicates and preserves quote integrity on multi-message chat (Demo Input 4)', () => {
    const raw = [
      'Client [10:01]: Hey, we need a landing page for our product launch',
      'Client [10:02]: Actually make it a full website with a blog',
      'Client [10:03]: Needs to look professional and modern',
      'Client [10:04]: Can we also add a contact form?',
      'Client [10:05]: Need it quickly, ideally responsive too',
    ].join('\n');
    const brief = analyze(raw, DEFAULT_LEXICON);

    for (const item of brief.items) {
      if (item.quote !== undefined && item.span !== undefined) {
        expect(raw.slice(item.span[0], item.span[1])).toBe(item.quote);
      }
    }

    const confirmedLabels = brief.items.filter((i) => i.kind === 'confirmed').map((i) => i.label);
    expect(confirmedLabels).toEqual(
      expect.arrayContaining(['landing page', 'website', 'blog', 'contact form']),
    );
  });

  it('handles mixed-language input without crashing (Demo Input 5)', () => {
    const raw = 'website venum, modern ah irukanum';
    const brief = analyze(raw, DEFAULT_LEXICON);

    expect(brief.items.find((i) => i.kind === 'confirmed')?.quote).toBe('website');
    expect(brief.items.find((i) => i.kind === 'unclear')?.quote).toBe('modern');
  });

  it('preserves UTF-16 offsets with extra whitespace, emoji, and URLs (Demo Input 6)', () => {
    const raw =
      '  Hey!!   Check https://example.com/modern-design 🚀   We want a   website   with a dashboard 📊   ';
    const brief = analyze(raw, DEFAULT_LEXICON);

    for (const item of brief.items) {
      if (item.quote !== undefined && item.span !== undefined) {
        expect(raw.slice(item.span[0], item.span[1])).toBe(item.quote);
      }
    }
    expect(brief.items.some((i) => i.quote === 'website')).toBe(true);
    expect(brief.items.some((i) => i.quote === 'dashboard')).toBe(true);
    // URL slug "modern" should not produce a false unclear hit
    expect(brief.items.some((i) => i.quote === 'modern')).toBe(false);
  });

  it('handles inputs with no risk words (Demo Input 7) and very short inputs (Demo Input 8)', () => {
    const brief7 = analyze('Add a contact form to the existing site', DEFAULT_LEXICON);
    expect(brief7.items.filter((i) => i.kind === 'unclear')).toHaveLength(0);
    expect(brief7.items.filter((i) => i.kind === 'confirmed').map((i) => i.quote)).toEqual(
      expect.arrayContaining(['contact form', 'site']),
    );
    expect(brief7.items.filter((i) => i.kind === 'missing')).toHaveLength(4);

    const brief8 = analyze('website', DEFAULT_LEXICON);
    expect(brief8.items.filter((i) => i.kind === 'confirmed').map((i) => i.quote)).toEqual([
      'website',
    ]);
    expect(brief8.items.filter((i) => i.kind === 'missing')).toHaveLength(4);
  });

  it('merges repeated risk words into one item with first span and matchCount', () => {
    const raw = 'Make a modern site, very modern and fast, really quickly.';
    const brief = analyze(raw, DEFAULT_LEXICON);
    const modern = brief.items.find((i) => i.kind === 'unclear' && i.label === 'modern');
    const quickly = brief.items.find((i) => i.kind === 'unclear' && i.label === 'quickly');

    expect(modern?.quote).toBe('modern');
    expect(modern?.matchCount).toBe(2);
    expect(modern?.allSpans).toHaveLength(2);

    expect(quickly?.quote).toBe('fast');
    expect(quickly?.matchCount).toBe(2);
    expect(quickly?.allSpans).toHaveLength(2);
  });

  it('is deterministic for identical inputs (I7) and analyzes 2,000+ chars in under 100ms', () => {
    const raw = 'Build a modern responsive website quickly with a blog. '.repeat(45);
    const start = performance.now();
    const first = analyze(raw, DEFAULT_LEXICON, { now: '2026-12-12T00:00:00.000Z' });
    const elapsed = performance.now() - start;
    const second = analyze(raw, DEFAULT_LEXICON, { now: '2026-12-12T00:00:00.000Z' });

    expect(elapsed).toBeLessThan(100);
    expect(first).toEqual(second);
  });
});
