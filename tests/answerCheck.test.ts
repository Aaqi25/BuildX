import { describe, expect, it } from 'vitest';
import { analyze, evaluateReply } from '../src/engine/index.ts';

describe('answerCheck (evaluateReply)', () => {
  it('classifies "ASAP, you decide." as Deflected for Deadline', () => {
    const brief = analyze('Build a modern website quickly.');
    const { evaluations, brief: updated } = evaluateReply(brief, 'ASAP, you decide.');

    const deadlineEval = evaluations.find(
      (e) => updated.items.find((i) => i.id === e.itemId)?.label === 'Deadline',
    );
    expect(deadlineEval?.status).toBe('deflected');
    expect(deadlineEval?.matchedText).toBeTruthy();
  });

  it('classifies concrete reply into Settled and Open appropriately', () => {
    const brief = analyze('Build a modern website quickly.');
    const reply = "By 20 February. Pages: home, about, contact. I'll send the content.";
    const { evaluations, brief: updated } = evaluateReply(brief, reply);

    const byLabel = (label: string) =>
      evaluations.find((e) => updated.items.find((i) => i.id === e.itemId)?.label === label);

    expect(byLabel('Deadline')?.status).toBe('settled');
    expect(byLabel('Pages')?.status).toBe('settled');
    expect(byLabel('Content owner')?.status).toBe('settled');
    expect(byLabel('Definition of done')?.status).toBe('open');

    // Verify all attached answer quotes strictly obey I1
    for (const item of updated.items) {
      if (item.answer) {
        expect(reply.slice(item.answer.span[0], item.answer.span[1])).toBe(item.answer.text);
      }
    }
  });

  it('classifies "Actually 8 pages, not 3." against confirmed "3 pages" as Conflicts', () => {
    const brief = analyze('We need a 3 pages website.');
    const { evaluations, brief: updated } = evaluateReply(brief, 'Actually 8 pages, not 3.');

    const pagesEval = evaluations.find(
      (e) => updated.items.find((i) => i.id === e.itemId)?.label === 'Pages',
    );
    expect(pagesEval?.status).toBe('conflicts');
    expect(updated.items.find((i) => i.label === 'Pages')?.status).toBe('conflicts');
  });

  it('supports numbered replies mapped to priority-ranked open items', () => {
    const brief = analyze('Build a website.');
    const reply = [
      '1) By 10 March',
      '2) 4 pages',
      '3) Not sure yet',
      '4) Ready when the contact form works and the owner signs off on staging.',
    ].join('\n');

    const { evaluations, brief: updated } = evaluateReply(brief, reply);
    const byLabel = (label: string) =>
      evaluations.find((e) => updated.items.find((i) => i.id === e.itemId)?.label === label);

    expect(byLabel('Deadline')?.status).toBe('settled');
    expect(byLabel('Pages')?.status).toBe('settled');
    expect(byLabel('Content owner')?.status).toBe('deflected');
    expect(byLabel('Definition of done')?.status).toBe('settled');
  });

  it('marks topic reference without typed value as Partial', () => {
    const brief = analyze('Build a website.');
    const { evaluations, brief: updated } = evaluateReply(
      brief,
      'We are still talking about the pages.',
    );
    const pagesEval = evaluations.find(
      (e) => updated.items.find((i) => i.id === e.itemId)?.label === 'Pages',
    );
    expect(pagesEval?.status).toBe('partial');
  });
});
