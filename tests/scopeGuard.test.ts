import { describe, expect, it } from 'vitest';
import {
  SCOPE_GUARD_HEADING,
  SCOPE_GUARD_LABEL,
  analyze,
  checkScope,
  formatScopeGuardText,
} from '../src/engine/index.ts';

describe('scopeGuard (checkScope)', () => {
  it('flags uncovered new deliverables and features with verified quotes', () => {
    const brief = analyze('Build a 3-page website with a contact form.');
    const later = 'Can we also add a blog and a booking system?';
    const result = checkScope(brief, later);

    expect(result.uncovered.map((u) => u.label)).toEqual(['blog', 'booking']);
    for (const item of result.uncovered) {
      expect(later.slice(item.span[0], item.span[1])).toBe(item.quote);
    }

    const formatted = formatScopeGuardText(result);
    expect(formatted).toContain(SCOPE_GUARD_HEADING);
    expect(formatted).toContain(SCOPE_GUARD_LABEL);
    expect(formatted.toLowerCase()).not.toMatch(
      /out of scope|extra charge|\bcost\b|\bprice\b|\bfee\b|\bhours?\b|\bdays?\b|\bweeks?\b|\$/i,
    );
  });

  it('marks matching confirmed nouns as covered and differing counts as differences', () => {
    const brief = analyze('Build a 3 pages website with a blog.');
    const later = 'Keep the blog, make it 5 pages instead of 3 pages.';
    const result = checkScope(brief, later);

    expect(result.covered.some((c) => c.label === 'blog')).toBe(true);
    expect(result.differences).toHaveLength(1);
    expect(result.differences[0]?.quote).toBe('5 pages');
    expect(result.differences[0]?.differsFrom?.detail).toContain('differs from confirmed line');
  });
});
