import { describe, expect, it } from 'vitest';
import {
  analyze,
  checkScope,
  createSnapshot,
  evaluateReply,
  loadLexicon,
  verifyBrief,
} from '../src/engine/index.ts';

const FIXED = '2026-12-12T00:00:00.000Z';

describe('engine determinism (I7, I10)', () => {
  it('returns byte-identical briefs for the same input and injected clock', () => {
    const a = analyze('Build a modern website quickly.', undefined, { now: FIXED });
    const b = analyze('Build a modern website quickly.', undefined, { now: FIXED });
    expect(a).toEqual(b);
    expect(a.createdAt).toBe(FIXED);
    expect(a.updatedAt).toBe(FIXED);
  });

  it('never reads a wall clock: an empty now stays empty', () => {
    const brief = analyze('Build a modern website quickly.');
    expect(brief.createdAt).toBe('');
    expect(brief.updatedAt).toBe('');
    const { brief: replied } = evaluateReply(brief, 'By 20 February.');
    expect(replied.updatedAt).toBe('');
    const { entry } = createSnapshot(replied);
    expect(entry.at).toBe('');
  });

  it('keeps reply evaluation and scope checking deterministic', () => {
    const brief = analyze('Build a 3-page website with a contact form.');
    const first = evaluateReply(brief, 'By 20 February. Pages: home, about, contact.');
    const second = evaluateReply(brief, 'By 20 February. Pages: home, about, contact.');
    expect(first.evaluations).toEqual(second.evaluations);
    expect(first.brief.items).toEqual(second.brief.items);

    const later = 'Can we also add a blog and a booking system?';
    expect(checkScope(brief, later)).toEqual(checkScope(brief, later));
  });

  it('re-verifies trail quotes and drops tampered ones (I10)', () => {
    const brief = analyze('Build a modern website quickly.', undefined, { now: FIXED });
    const item = brief.items.find((entry) => entry.label === 'modern');
    expect(item?.trail?.length).toBeGreaterThan(0);

    const tampered = {
      ...brief,
      items: brief.items.map((entry) =>
        entry.id === item?.id
          ? {
              ...entry,
              trail: [
                ...(entry.trail ?? []),
                {
                  type: 'quoted' as const,
                  at: FIXED,
                  source: 'request' as const,
                  quote: 'invented',
                  span: [0, 8] as [number, number],
                },
              ],
            }
          : entry,
      ),
    };
    const verified = verifyBrief(tampered);
    const verifiedItem = verified.brief.items.find((entry) => entry.id === item?.id);
    expect(
      verifiedItem?.trail?.some((event) => event.type === 'quoted' && event.quote === 'invented'),
    ).toBe(false);
  });

  it('merges lexicon packs deterministically with custom words winning', () => {
    const custom = {
      id: 'custom-speed',
      label: 'speed',
      phrases: ['modern'],
      patterns: ['modern'],
      severity: 4,
      reason: 'Custom override',
      readings: ['Faster rendering', 'Faster delivery'],
      question: 'Which kind of speed matters?',
    };
    const merged = loadLexicon(['core-web'], [custom]);
    const modernEntries = merged.riskWords.filter((entry) => entry.phrases.includes('modern'));
    expect(modernEntries).toHaveLength(1);
    expect(modernEntries[0]?.id).toBe('custom-speed');
    expect(loadLexicon(['core-web'], [custom])).toEqual(merged);
  });
});
