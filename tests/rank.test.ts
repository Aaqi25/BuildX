import { describe, expect, it } from 'vitest';
import {
  TOP5_EMPTY_MESSAGE,
  TOP5_PREFIX,
  TOP5_SUFFIX,
  analyze,
  buildTop5Message,
  formatTop5,
  rankBlockers,
} from '../src/engine/index.ts';

describe('rankBlockers & Top-5', () => {
  it('ranks essentials first in fixed tie-breaker order, then risk words by severity and text offset', () => {
    const brief = analyze('Make a professional and modern website quickly with e-commerce.');
    const ranked = rankBlockers(brief.items);

    expect(ranked.slice(0, 4).map((i) => i.label)).toEqual([
      'Deadline',
      'Pages',
      'Content owner',
      'Definition of done',
    ]);

    // Risk words after essentials: quickly (sev 5), e-commerce (sev 4), modern (sev 3), professional (sev 2)
    expect(ranked.slice(4).map((i) => i.label)).toEqual([
      'quickly',
      'e-commerce',
      'modern',
      'professional',
    ]);
  });

  it('breaks equal-severity risk-word ties by order in text', () => {
    const brief = analyze('Need a modern, simple, secure site.');
    const ranked = rankBlockers(brief.items);
    const riskLabels = ranked.slice(4).map((i) => i.label);
    expect(riskLabels).toEqual(['modern', 'simple', 'secure']);
  });

  it('builds a single-paragraph Top-5 message with exact prefix, suffix, and 5 inline questions', () => {
    const brief = analyze('Build a modern website quickly.');
    const top5 = formatTop5(brief);

    expect(top5.questions).toHaveLength(5);
    expect(top5.text.startsWith(TOP5_PREFIX)).toBe(true);
    expect(top5.text.endsWith(TOP5_SUFFIX)).toBe(true);
    expect(top5.text).not.toContain('\n');
    expect(top5.text).toContain('1) ');
    expect(top5.text).toContain('5) ');
    expect(top5.text).not.toContain('6) ');
  });

  it('includes all questions when fewer than 5 blockers exist, or empty message when 0', () => {
    const oneMissing = analyze(
      "We want a 3-page site by 15 January. I'll send the photos and text.",
    );
    const msg = buildTop5Message(oneMissing);
    expect(msg).toContain('1) ');
    expect(msg).not.toContain('2) ');

    const complete = analyze(
      "We want a 3-page site by 15 January. I'll send the photos and text. Done when approved by the founder.",
    );
    expect(buildTop5Message(complete)).toBe(TOP5_EMPTY_MESSAGE);
  });
});
