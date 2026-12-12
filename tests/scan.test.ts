import { describe, expect, it } from 'vitest';
import { compileLiteralPattern, loadLexicon, scanRaw } from '../src/engine/index.ts';

const lexicon = loadLexicon(['core-web']);

function labels(raw: string) {
  const scan = scanRaw(raw, lexicon);
  return {
    risk: scan.riskMatches.map((m) => m.label),
    deliverable: scan.deliverableMatches.map((m) => m.label),
  };
}

describe('Unicode-aware literal scanning (I12)', () => {
  it('treats phrases as literal text and never as user-supplied regex', () => {
    const regex = compileLiteralPattern('modern (site)');
    expect(regex.test('a modern (site) here')).toBe(true);
    expect(regex.test('a modern site here')).toBe(false);
    expect(regex.test('a modernXsite here')).toBe(false);
  });

  it('matches phrases next to non-Latin text without breaking UTF-16 offsets', () => {
    const raw = 'नमस्ते modern वेबसाइट';
    const scan = scanRaw(raw, lexicon);
    const modern = scan.riskMatches.find((m) => m.label === 'modern');
    expect(modern).toBeDefined();
    expect(raw.slice(modern!.span[0], modern!.span[1])).toBe(modern!.quote);
  });

  it('does not match a phrase inside a longer Unicode word', () => {
    expect(labels('modernisation of the café').risk).not.toContain('modern');
    const raw = 'café modern';
    const modern = scanRaw(raw, lexicon).riskMatches.find((m) => m.label === 'modern');
    expect(modern && raw.slice(modern.span[0], modern.span[1])).toBe('modern');
  });

  it('keeps underscore and digit boundaries closed', () => {
    expect(labels('modern_website').risk).not.toContain('modern');
    expect(labels('modern2').risk).not.toContain('modern');
  });

  it('limits matches to the allowed regions for labelled chats (I9)', () => {
    const raw = 'modern website in this body';
    const allowed: Array<[number, number]> = [[0, 15]];
    const limited = scanRaw(raw, lexicon, allowed);
    for (const match of limited.riskMatches) {
      expect(match.span[1]).toBeLessThanOrEqual(15);
    }
    expect(limited.riskMatches.map((m) => m.label)).toContain('modern');
  });
});
