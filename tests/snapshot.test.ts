import { describe, expect, it } from 'vitest';
import {
  SNAPSHOT_CLOSING,
  analyze,
  buildSnapshotMarkdown,
  buildSnapshotText,
  createSnapshot,
  evaluateReply,
} from '../src/engine/index.ts';

describe('snapshot', () => {
  it('ends both plain text and markdown snapshots with "Reply YES if this matches."', () => {
    const base = analyze('Build a modern website quickly.');
    const { brief } = evaluateReply(
      base,
      "By 20 February. Pages: home, about, contact. I'll send the content.",
    );

    const txt = buildSnapshotText(brief);
    const md = buildSnapshotMarkdown(brief);

    expect(txt.trimEnd().endsWith(SNAPSHOT_CLOSING)).toBe(true);
    expect(md.trimEnd().endsWith(SNAPSHOT_CLOSING)).toBe(true);
    expect(txt).toContain('"website"');
    expect(txt).toContain('"By 20 February"');
    expect(txt).toContain('"Pages: home, about, contact"');
    expect(md).toContain('## Agreement Snapshot');
  });

  it('creates versioned snapshots in sequence', () => {
    const brief = analyze('Build a website.');
    const first = createSnapshot(brief, '2026-12-12T10:00:00Z');
    const second = createSnapshot(first.brief, '2026-12-12T10:05:00Z');

    expect(first.entry.version).toBe(1);
    expect(second.entry.version).toBe(2);
    expect(second.brief.snapshots).toHaveLength(2);
  });
});
