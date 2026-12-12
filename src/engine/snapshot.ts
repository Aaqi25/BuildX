import type { Brief, Deliverable, Item, SnapshotEntry } from './types.ts';
import { verifyBrief } from './verify.ts';

export const SNAPSHOT_CLOSING = 'Reply YES if this matches.';

interface SnapshotParts {
  confirmedItems: Item[];
  settledAnswers: Item[];
  deliverables: Deliverable[];
}

function collectSnapshotParts(brief: Brief): SnapshotParts {
  const verified = verifyBrief(brief).brief;
  const confirmedItems = verified.items.filter(
    (item) => item.kind === 'confirmed' && item.status !== 'conflicts',
  );
  const settledAnswers = verified.items.filter(
    (item) => item.kind !== 'confirmed' && item.status === 'settled' && item.answer !== undefined,
  );
  const deliverables = verified.deliverables.filter((d) => !d.tbc);
  return { confirmedItems, settledAnswers, deliverables };
}

/**
 * Builds a plain-text Agreement Snapshot listing confirmed lines and settled answers,
 * ending with the exact required sentence `Reply YES if this matches.`.
 */
export function buildSnapshotText(brief: Brief): string {
  const { confirmedItems, settledAnswers, deliverables } = collectSnapshotParts(brief);

  const lines: string[] = ['Agreement Snapshot', ''];

  lines.push('Confirmed:');
  if (confirmedItems.length === 0) {
    lines.push('- None confirmed yet');
  } else {
    for (const item of confirmedItems) {
      const quotePart = item.quote ? ` "${item.quote}"` : '';
      lines.push(`- ${item.label}:${quotePart}`);
    }
  }

  if (settledAnswers.length > 0) {
    lines.push('');
    lines.push('Confirmed from reply:');
    for (const item of settledAnswers) {
      const answerText = item.answer?.text ?? '';
      lines.push(`- ${item.label}: "${answerText}"`);
    }
  }

  if (deliverables.length > 0) {
    lines.push('');
    lines.push('Deliverables:');
    for (const deliv of deliverables) {
      lines.push(`- ${deliv.text}`);
    }
  }

  lines.push('');
  lines.push(SNAPSHOT_CLOSING);

  return lines.join('\n');
}

/**
 * Builds a Markdown Agreement Snapshot ending with `Reply YES if this matches.`.
 */
export function buildSnapshotMarkdown(brief: Brief): string {
  const { confirmedItems, settledAnswers, deliverables } = collectSnapshotParts(brief);

  const lines: string[] = ['## Agreement Snapshot', ''];

  lines.push('### Confirmed');
  if (confirmedItems.length === 0) {
    lines.push('- None confirmed yet');
  } else {
    for (const item of confirmedItems) {
      const quotePart = item.quote ? ` "${item.quote}"` : '';
      lines.push(`- **${item.label}**:${quotePart}`);
    }
  }

  if (settledAnswers.length > 0) {
    lines.push('');
    lines.push('### Confirmed from reply');
    for (const item of settledAnswers) {
      const answerText = item.answer?.text ?? '';
      lines.push(`- **${item.label}**: "${answerText}"`);
    }
  }

  if (deliverables.length > 0) {
    lines.push('');
    lines.push('### Deliverables');
    for (const deliv of deliverables) {
      lines.push(`- ${deliv.text}`);
    }
  }

  lines.push('');
  lines.push(SNAPSHOT_CLOSING);

  return lines.join('\n');
}

/**
 * Appends a new versioned Agreement Snapshot to the brief.
 */
export function createSnapshot(
  brief: Brief,
  at = new Date().toISOString(),
): { entry: SnapshotEntry; brief: Brief } {
  const maxVersion = brief.snapshots.reduce((max, s) => (s.version > max ? s.version : max), 0);
  const entry: SnapshotEntry = {
    version: maxVersion + 1,
    at,
    text: buildSnapshotText(brief),
  };

  return {
    entry,
    brief: {
      ...brief,
      snapshots: [...brief.snapshots, entry],
      updatedAt: at,
    },
  };
}
