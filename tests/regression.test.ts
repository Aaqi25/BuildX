import { describe, expect, it } from 'vitest';
import { analyze, evaluateReply, formatTop5, verifyBrief } from '../src/engine/index.ts';

describe('Section 12 regression inputs', () => {
  it('1. Vague website request: "Build a modern website quickly."', () => {
    const brief = analyze('Build a modern website quickly.');
    const confirmed = brief.items.filter((i) => i.kind === 'confirmed');
    const unclear = brief.items.filter((i) => i.kind === 'unclear');
    const missing = brief.items.filter((i) => i.kind === 'missing');
    const questions = brief.items.filter((i) => i.question);
    const top5 = formatTop5(brief);

    expect(confirmed.map((i) => i.quote)).toEqual(['website']);
    expect(unclear.map((i) => i.quote)).toEqual(['modern', 'quickly']);
    expect(missing.map((i) => i.label)).toEqual([
      'Deadline',
      'Pages',
      'Content owner',
      'Definition of done',
    ]);
    expect(questions).toHaveLength(6);
    expect(top5.questions).toHaveLength(5);
  });

  it('2. Marketplace comparison + ASAP: "I need a simple online store like Amazon, ASAP."', () => {
    const brief = analyze('I need a simple online store like Amazon, ASAP.');
    const confirmed = brief.items.filter((i) => i.kind === 'confirmed');
    const unclear = brief.items.filter((i) => i.kind === 'unclear');
    const missing = brief.items.filter((i) => i.kind === 'missing');

    expect(confirmed.map((i) => i.quote)).toEqual(['online store']);
    expect(unclear.map((i) => i.quote)).toEqual(['simple', 'like Amazon', 'ASAP']);
    expect(missing.map((i) => i.label)).toEqual([
      'Deadline',
      'Pages',
      'Content owner',
      'Definition of done',
    ]);
  });

  it('3. Concrete bakery site', () => {
    const raw =
      "Hi! We want a 3-page site for our bakery, launch by 15 January. I'll send the photos and text.";
    const brief = analyze(raw);
    const confirmed = brief.items.filter((i) => i.kind === 'confirmed');
    const unclear = brief.items.filter((i) => i.kind === 'unclear');
    const missing = brief.items.filter((i) => i.kind === 'missing');

    expect(unclear).toHaveLength(0);
    expect(missing.map((i) => i.label)).toEqual(['Definition of done']);
    expect(confirmed.find((i) => i.label === 'Pages')?.quote).toBe('3-page');
    expect(confirmed.find((i) => i.label === 'Deadline')?.quote).toBe('by 15 January');
    expect(confirmed.find((i) => i.label === 'Content owner')?.quote).toBe(
      "I'll send the photos and text",
    );
  });

  it('4. Multi-message chat preserves quote integrity and merges duplicates cleanly', () => {
    const raw = [
      'Client [10:01]: Hey, we need a landing page for our product launch',
      'Client [10:02]: Actually make it a full website with a blog',
      'Client [10:03]: Needs to look professional and modern',
      'Client [10:04]: Can we also add a contact form?',
      'Client [10:05]: Need it quickly, ideally responsive too',
    ].join('\n');

    const brief = analyze(raw);
    const { dropped } = verifyBrief(brief);
    expect(dropped).toEqual([]);

    const confirmedLabels = brief.items.filter((i) => i.kind === 'confirmed').map((i) => i.label);
    expect(confirmedLabels).toEqual(
      expect.arrayContaining(['landing page', 'website', 'blog', 'contact form']),
    );
  });

  it('5. Mixed-language (Tanglish/Hinglish + English) does not crash and detects English tokens', () => {
    const raw = 'website venum, modern ah irukanum';
    const brief = analyze(raw);

    expect(brief.items.find((i) => i.kind === 'confirmed' && i.quote === 'website')).toBeDefined();
    expect(brief.items.find((i) => i.kind === 'unclear' && i.quote === 'modern')).toBeDefined();
  });

  it('6. Whitespace, emoji, and URLs preserve strict UTF-16 quote integrity', () => {
    const raw =
      '  Hey!!   Check https://example.com/modern-design 🚀   We want a   website   with a dashboard 📊   ';
    const brief = analyze(raw);
    const { dropped } = verifyBrief(brief);
    expect(dropped).toEqual([]);

    for (const item of brief.items) {
      if (item.quote !== undefined && item.span !== undefined) {
        expect(raw.slice(item.span[0], item.span[1])).toBe(item.quote);
      }
    }
  });

  it('7. No risk words: "Add a contact form to the existing site"', () => {
    const brief = analyze('Add a contact form to the existing site');
    const unclear = brief.items.filter((i) => i.kind === 'unclear');
    const confirmed = brief.items.filter((i) => i.kind === 'confirmed');
    const missing = brief.items.filter((i) => i.kind === 'missing');

    expect(unclear).toHaveLength(0);
    expect(confirmed.some((i) => i.quote === 'contact form')).toBe(true);
    expect(missing).toHaveLength(4);
  });

  it('8. Very short input: "website"', () => {
    const brief = analyze('website');
    const confirmed = brief.items.filter((i) => i.kind === 'confirmed');
    const missing = brief.items.filter((i) => i.kind === 'missing');

    expect(confirmed.map((i) => i.quote)).toEqual(['website']);
    expect(missing.map((i) => i.label)).toEqual([
      'Deadline',
      'Pages',
      'Content owner',
      'Definition of done',
    ]);
  });

  it('Reply samples 1, 2, and 3 classify as expected', () => {
    // Sample 1: ASAP, you decide. -> Deadline: Deflected
    const b1 = analyze('Build a modern website quickly.');
    const r1 = evaluateReply(b1, 'ASAP, you decide.');
    expect(r1.brief.items.find((i) => i.label === 'Deadline')?.status).toBe('deflected');

    // Sample 2: By 20 February. Pages: home, about, contact. I'll send the content.
    const b2 = analyze('Build a modern website quickly.');
    const r2 = evaluateReply(
      b2,
      "By 20 February. Pages: home, about, contact. I'll send the content.",
    );
    expect(r2.brief.items.find((i) => i.label === 'Deadline')?.status).toBe('settled');
    expect(r2.brief.items.find((i) => i.label === 'Pages')?.status).toBe('settled');
    expect(r2.brief.items.find((i) => i.label === 'Content owner')?.status).toBe('settled');
    expect(r2.brief.items.find((i) => i.label === 'Definition of done')?.status).toBe('open');

    // Sample 3: Actually 8 pages, not 3. against confirmed "3 pages" -> Pages: Conflicts
    const b3 = analyze('We need 3 pages for our website.');
    const r3 = evaluateReply(b3, 'Actually 8 pages, not 3.');
    expect(r3.brief.items.find((i) => i.label === 'Pages')?.status).toBe('conflicts');
  });
});
