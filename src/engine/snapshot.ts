import { stableHash } from './hash.ts';
import type {
  Brief,
  Deliverable,
  Item,
  SnapshotConfirmation,
  SnapshotEntry,
  TrailEvent,
} from './types.ts';
import { verifyBrief } from './verify.ts';

export const SNAPSHOT_CLOSING = 'Reply YES if this matches.';
export const SNAPSHOT_FOLLOW_UP =
  'Thanks for flagging that. Could you tell me exactly which lines changed, and what they should say instead?';
export const SNAPSHOT_THANKS = 'Thanks — noted.';

const CONFIRM_REGEX =
  /\b(?:yes|yep|yeah|correct|confirmed|approved|looks good|that'?s right|all good|sounds good)\b/i;
const CONDITIONAL_REGEX =
  /\b(?:yes[,\s]+but|but only|only if|as long as|provided that|except|apart from|if you can|with one change)\b/i;
const CHANGES_REGEX =
  /\b(?:no|not quite|actually|instead|change|update|wrong|different|scrap|remove|replace)\b/i;
const ACK_REGEX = /\b(?:ok|okay|noted|acknowledged|received|got it)\b/i;

export function classifySnapshotConfirmation(replyText: string): SnapshotConfirmation {
  const text = replyText.trim();
  const match =
    CONDITIONAL_REGEX.exec(text) ??
    CONFIRM_REGEX.exec(text) ??
    CHANGES_REGEX.exec(text) ??
    ACK_REGEX.exec(text);
  const start = match?.index ?? 0;
  const end = match ? start + match[0].length : text.length;
  const quote = replyText.slice(start, end);
  const replyId = `reply-${stableHash(`snapshot-confirm:${text}`)}`;

  let status: SnapshotConfirmation['status'] = 'unclear';
  if (CONDITIONAL_REGEX.test(text)) {
    status = 'conditional';
  } else if (CONFIRM_REGEX.test(text)) {
    status = 'confirmed';
  } else if (CHANGES_REGEX.test(text)) {
    status = 'changes';
  } else if (ACK_REGEX.test(text)) {
    status = 'acknowledged';
  }

  return {
    status,
    replyId,
    quote,
    span: [start, end],
    at: '',
  };
}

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
  at: string = brief.updatedAt ?? '',
): { entry: SnapshotEntry; brief: Brief } {
  const maxVersion = brief.snapshots.reduce((max, s) => (s.version > max ? s.version : max), 0);
  const version = maxVersion + 1;
  const parts = collectSnapshotParts(brief);
  const includedItemIds = [...parts.confirmedItems, ...parts.settledAnswers].map((item) => item.id);
  const entry: SnapshotEntry = {
    version,
    at,
    text: buildSnapshotText(brief),
    includedItemIds,
  };

  const items = brief.items.map((item) => {
    if (!includedItemIds.includes(item.id)) return item;
    const event: TrailEvent = { type: 'snapshotted', at, version };
    return { ...item, trail: [...(item.trail ?? []), event] };
  });

  return {
    entry,
    brief: {
      ...brief,
      items,
      snapshots: [...brief.snapshots, entry],
      updatedAt: at,
    },
  };
}

/**
 * Records a client's reply to the latest Agreement Snapshot and classifies it
 * without changing any confirmed line automatically.
 */
export function confirmSnapshot(
  brief: Brief,
  replyText: string,
  at: string = brief.updatedAt ?? '',
): { confirmation: SnapshotConfirmation; brief: Brief } {
  const base = classifySnapshotConfirmation(replyText);
  const replyIndex = brief.replyHistory.length;
  const replyId = `reply-${stableHash(`${brief.id}:${replyIndex}:${replyText}`)}`;
  const confirmation: SnapshotConfirmation = { ...base, replyId, at };
  const versions = brief.snapshots;
  const latest = versions[versions.length - 1];
  const version = latest?.version ?? 0;
  const included = latest?.includedItemIds;

  const items = brief.items.map((item) => {
    if (included && !included.includes(item.id)) return item;
    if (!included && item.status !== 'settled' && item.kind !== 'confirmed') return item;
    if (item.kind === 'missing') return item;
    const event: TrailEvent = {
      type: 'confirmed',
      at,
      version,
      replyId,
      quote: confirmation.quote,
      span: confirmation.span,
    };
    return { ...item, trail: [...(item.trail ?? []), event] };
  });

  const snapshots = latest ? [...versions.slice(0, -1), { ...latest, confirmation }] : versions;

  return {
    confirmation,
    brief: {
      ...brief,
      replyHistory: [...brief.replyHistory, { id: replyId, at, text: replyText }],
      snapshots,
      items,
      updatedAt: at,
    },
  };
}

export function buildSnapshotFollowUp(confirmation: SnapshotConfirmation): string {
  if (confirmation.status === 'changes' || confirmation.status === 'conditional') {
    return SNAPSHOT_FOLLOW_UP;
  }
  if (confirmation.status === 'confirmed' || confirmation.status === 'acknowledged') {
    return SNAPSHOT_THANKS;
  }
  return 'Thanks — I want to make sure I read that correctly. Could you confirm whether the snapshot matches, or tell me which lines changed?';
}
