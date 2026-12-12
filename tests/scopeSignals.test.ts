import { describe, expect, it } from 'vitest';
import {
  SCOPE_REPLY_DRAFT_HEADING,
  analyze,
  buildScopeReplyDraft,
  checkScope,
  formatScopeGuardText,
} from '../src/engine/index.ts';

const FORBIDDEN =
  /out of scope|extra charge|\bcost\b|\bprice\b|\bfee\b|\bhours?\b|\bdays?\b|\bweeks?\b|\$|guarantee|legally|contract/i;

describe('framing signals and neutral reply drafts (Phase E)', () => {
  it('flags minimizer wording next to an uncovered request', () => {
    const brief = analyze('Build a 3-page website with a contact form.');
    const later = 'Can we also just add a blog?';
    const result = checkScope(brief, later);

    expect(result.uncovered.map((item) => item.label)).toContain('blog');
    const signal = result.signals.find((entry) => entry.phrase === 'just');
    expect(signal?.kind).toBe('minimizer');
    expect(later.slice(signal!.span[0], signal!.span[1])).toBe('just');
    expect(result.combined.length).toBeGreaterThan(0);
  });

  it('links a reopen signal to a settled line without claiming what changed', () => {
    const brief = analyze('Build a 3-page website with a contact form.');
    const later = 'Actually, change the deadline to March.';
    const result = checkScope(brief, later);
    const reopen = result.signals.find((signal) => signal.kind === 'reopen');
    expect(reopen).toBeDefined();
    const combined = result.combined.find((entry) => entry.signals[0]?.kind === 'reopen');
    expect(combined?.reopenSettled).toBeDefined();
  });

  it('drafts a neutral reply that asks rather than asserts', () => {
    const brief = analyze('Build a 3-page website with a contact form.');
    const result = checkScope(brief, 'Can we also just add a blog?');
    const draft = buildScopeReplyDraft(result);

    expect(SCOPE_REPLY_DRAFT_HEADING.toLowerCase()).toContain('neutral');
    expect(draft.toLowerCase()).toContain('could you confirm');
    expect(draft).not.toMatch(FORBIDDEN);
    expect(formatScopeGuardText(result)).not.toMatch(FORBIDDEN);
  });
});
