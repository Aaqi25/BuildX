import { describe, expect, it } from 'vitest';
import {
  analyze,
  blockers,
  evaluateReply,
  formatGateLabel,
  isReadyToQuote,
} from '../src/engine/index.ts';

describe('gate (blockers & isReadyToQuote)', () => {
  it('is not ready when blockers remain and never outputs percentages', () => {
    const brief = analyze('Build a modern website quickly.');
    const open = blockers(brief);
    expect(open).toHaveLength(6);
    expect(isReadyToQuote(brief)).toBe(false);

    const label = formatGateLabel(brief);
    expect(label).toBe('Not ready: 6 open blockers');
    expect(label).not.toContain('%');
  });

  it('turns ready only when all unclear and missing items are settled', () => {
    const brief = analyze("We want a 3-page site by 15 January. I'll send the photos and text.");
    expect(isReadyToQuote(brief)).toBe(false);
    expect(formatGateLabel(brief)).toBe('Not ready: 1 open blocker');

    const { brief: settled } = evaluateReply(
      brief,
      'Done when all pages are published and approved by the owner.',
    );
    expect(blockers(settled)).toEqual([]);
    expect(isReadyToQuote(settled)).toBe(true);
    expect(formatGateLabel(settled)).toBe('Ready to quote');
  });
});
