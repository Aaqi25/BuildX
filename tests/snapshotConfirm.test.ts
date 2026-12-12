import { describe, expect, it } from 'vitest';
import {
  buildSnapshotFollowUp,
  classifySnapshotConfirmation,
  confirmSnapshot,
  createSnapshot,
  analyze,
  verifyBrief,
} from '../src/engine/index.ts';

const FIXED = '2026-12-12T00:00:00.000Z';

describe('snapshot confirmation (Phase F)', () => {
  it('classifies yes, conditional, changes, acknowledgement, and unclear replies', () => {
    expect(classifySnapshotConfirmation('Yes, that matches.').status).toBe('confirmed');
    expect(classifySnapshotConfirmation('Yes, but change the deadline.').status).toBe(
      'conditional',
    );
    expect(classifySnapshotConfirmation('No, that is wrong.').status).toBe('changes');
    expect(classifySnapshotConfirmation('OK').status).toBe('acknowledged');
    expect(classifySnapshotConfirmation('Hmm, maybe.').status).toBe('unclear');
  });

  it('records a verified confirmation on the latest snapshot and item trail', () => {
    const base = analyze('Build a modern website quickly.', undefined, { now: FIXED });
    const { entry, brief: withSnapshot } = createSnapshot(base, FIXED);
    expect(entry.includedItemIds?.length).toBeGreaterThan(0);

    const { confirmation, brief } = confirmSnapshot(withSnapshot, 'Yes, that matches.', FIXED);
    expect(confirmation.status).toBe('confirmed');
    expect(confirmation.at).toBe(FIXED);
    expect(brief.snapshots.at(-1)?.confirmation?.status).toBe('confirmed');

    const trailKinds = brief.items.flatMap((item) => item.trail?.map((event) => event.type));
    expect(trailKinds).toContain('snapshotted');
    expect(verifyBrief(brief).dropped).toEqual([]);
  });

  it('offers a neutral follow-up for changes and thanks for a match', () => {
    const changed = classifySnapshotConfirmation('No, that is wrong.');
    expect(buildSnapshotFollowUp(changed).toLowerCase()).toContain('which lines changed');
    const ok = classifySnapshotConfirmation('Yes, that matches.');
    expect(buildSnapshotFollowUp(ok).toLowerCase()).toContain('thanks');
  });

  it('drops a tampered snapshot confirmation during verification', () => {
    const base = analyze('Build a modern website quickly.', undefined, { now: FIXED });
    const { brief: withSnapshot } = createSnapshot(base, FIXED);
    const { brief } = confirmSnapshot(withSnapshot, 'Yes, that matches.', FIXED);

    const tampered = {
      ...brief,
      snapshots: brief.snapshots.map((snapshot) => ({
        ...snapshot,
        confirmation: snapshot.confirmation
          ? { ...snapshot.confirmation, quote: 'invented', span: [0, 8] as [number, number] }
          : undefined,
      })),
    };
    const verified = verifyBrief(tampered).brief;
    expect(verified.snapshots.at(-1)?.confirmation).toBeUndefined();
  });
});
