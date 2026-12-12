import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyze, defaultLexicon } from '../src/engine/index.ts';

const LEXICON_TOKENS = [
  ...defaultLexicon.riskWords.flatMap((r) => r.patterns),
  ...defaultLexicon.deliverableNouns.flatMap((d) => d.patterns),
  'by Friday',
  'by 15 January',
  '3 pages',
  '5-page',
  "I'll send the photos and text",
  'done when approved by client',
  'ASAP',
  '🚀',
  'https://example.com/modern',
];

const NOISE_WORDS = [
  'hello',
  'please',
  'build',
  'need',
  'want',
  'bakery',
  'project',
  'quickly,',
  'thanks!',
  '   ',
  '\n',
];

const ALLOWED_QUESTION_DIGITS = new Set(
  [
    ...defaultLexicon.riskWords.map((r) => r.question),
    ...defaultLexicon.essentials.map((e) => e.question),
  ].flatMap((q) => q.match(/\d+/g) ?? []),
);

describe('property invariants (I1 & I3)', () => {
  it('satisfies I1 quote integrity and I3 no invented numbers across arbitrary inputs', () => {
    const tokenArb = fc.oneof(
      fc.constantFrom(...LEXICON_TOKENS),
      fc.constantFrom(...NOISE_WORDS),
      fc.string({ minLength: 0, maxLength: 20 }),
    );

    const rawArb = fc
      .array(tokenArb, { minLength: 0, maxLength: 25 })
      .map((parts) => parts.join(' '));

    fc.assert(
      fc.property(rawArb, (raw) => {
        const brief = analyze(raw);
        const inputDigits = new Set(raw.match(/\d+/g) ?? []);

        for (const item of brief.items) {
          // I1: quote must match exact slice in raw
          if (item.quote !== undefined || item.span !== undefined) {
            expect(item.quote).toBeTypeOf('string');
            expect(item.span).toHaveLength(2);
            const [start, end] = item.span!;
            expect(raw.slice(start, end)).toBe(item.quote);
          }

          if (item.allSpans) {
            for (const [s, e] of item.allSpans) {
              expect(s).toBeGreaterThanOrEqual(0);
              expect(e).toBeLessThanOrEqual(raw.length);
              expect(s).toBeLessThan(e);
            }
          }

          // I3: no invented digits or time/price numbers in quotes, reasons, or readings
          if (item.quote) {
            for (const d of item.quote.match(/\d+/g) ?? []) {
              expect(inputDigits.has(d)).toBe(true);
            }
          }
          if (item.reason) {
            expect(item.reason).not.toMatch(/\d|\$|€|£/);
          }
          if (item.readings) {
            for (const reading of item.readings) {
              expect(reading).not.toMatch(/\d|\$|€|£|\bhours?\b|\bdays?\b|\bweeks?\b|\bmonths?\b/i);
            }
          }
          if (item.question) {
            for (const d of item.question.match(/\d+/g) ?? []) {
              expect(inputDigits.has(d) || ALLOWED_QUESTION_DIGITS.has(d)).toBe(true);
            }
          }
        }

        for (const deliv of brief.deliverables) {
          expect(deliv.text).not.toMatch(/\d|\$|€|£/);
        }
      }),
      { numRuns: 150 },
    );
  });
});
