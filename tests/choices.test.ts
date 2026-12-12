import { describe, expect, it } from 'vitest';
import { analyze, evaluateReply } from '../src/engine/index.ts';

describe('choice questions (Phase C)', () => {
  it('adds lettered options capped at five including a custom option', () => {
    const brief = analyze('Build a modern website quickly.');
    const modern = brief.items.find((item) => item.label === 'modern');
    expect(modern?.options?.length).toBeGreaterThan(1);
    expect(modern?.options?.length).toBeLessThanOrEqual(5);
    expect(modern?.options?.map((option) => option.key)).toEqual(
      modern?.options?.map((_, index) => 'ABCDE'[index]),
    );
    expect(modern?.options?.at(-1)?.other).toBe(true);
  });

  it('settles an item when the client replies with a choice letter', () => {
    const brief = analyze('Build a modern website quickly.');
    const modern = brief.items.find((item) => item.label === 'modern')!;
    const firstKey = modern.options![0]!.key;
    const { evaluations, brief: updated } = evaluateReply(brief, firstKey);
    const modernEval = evaluations.find((evaluation) => evaluation.itemId === modern.id);
    expect(modernEval?.status).toBe('settled');
    expect(modernEval?.chosenKey).toBe(firstKey);

    const updatedModern = updated.items.find((item) => item.id === modern.id);
    expect(updatedModern?.chosen?.key).toBe(firstKey);
    expect(updatedModern?.answer?.text).toBe(firstKey);
  });

  it('accepts "Option B)" as well as a bare letter', () => {
    const brief = analyze('Build a modern website quickly.');
    const modern = brief.items.find((item) => item.label === 'modern')!;
    const key = modern.options![1]!.key;
    const { evaluations } = evaluateReply(brief, `Option ${key})`);
    expect(evaluations.find((evaluation) => evaluation.itemId === modern.id)?.chosenKey).toBe(key);
  });

  it('offers content-owner choices on the missing essential', () => {
    const brief = analyze('Build a modern website quickly.');
    const contentOwner = brief.items.find((item) => item.label === 'Content owner');
    expect(contentOwner?.options?.map((option) => option.key)).toEqual(['A', 'B', 'C', 'D']);
  });
});
