import { clientRegions, isSpanInsideRegions } from './parse.ts';
import type { Brief, Item, TrailEvent } from './types.ts';

function isValidSpanTuple(span: unknown, maxLength: number): span is [number, number] {
  if (!Array.isArray(span) || span.length !== 2) {
    return false;
  }
  const [start, end] = span;
  return (
    typeof start === 'number' &&
    typeof end === 'number' &&
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end > start &&
    end <= maxLength
  );
}

/**
 * Verifies Invariant I1 for a single quote and span against raw source text.
 */
export function verifyQuote(
  raw: string,
  quote: string | undefined,
  span: [number, number] | undefined,
): boolean {
  if (typeof quote !== 'string' || quote.length === 0 || !isValidSpanTuple(span, raw.length)) {
    return false;
  }
  return raw.slice(span[0], span[1]) === quote;
}

function verifyItemQuote(raw: string, item: Item): boolean {
  const requiresQuote = !item.manual && (item.kind === 'confirmed' || item.kind === 'unclear');
  if (item.quote === undefined && item.span === undefined) {
    return !requiresQuote;
  }
  return verifyQuote(raw, item.quote, item.span);
}

function verifyAnswerQuote(brief: Brief, item: Item): boolean {
  if (!item.answer) {
    return true;
  }
  const { text, span, replyIndex } = item.answer;
  if (replyIndex !== undefined) {
    const reply = brief.replyHistory[replyIndex];
    if (!reply) {
      return false;
    }
    return verifyQuote(reply.text, text, span);
  }
  const latestReply = brief.replyHistory[brief.replyHistory.length - 1];
  if (!latestReply) {
    return false;
  }
  return verifyQuote(latestReply.text, text, span);
}

function replyForTrail(brief: Brief, replyId: string | undefined) {
  if (replyId) {
    const matched = brief.replyHistory.find((reply) => reply.id === replyId);
    if (matched) return matched;
  }
  return brief.replyHistory[brief.replyHistory.length - 1];
}

/**
 * I10: every quote stored on the trail is re-checked against its source text.
 * Events with an unverifiable quote are removed; non-quote events stay.
 */
export function verifyTrailEvent(brief: Brief, event: TrailEvent): boolean {
  switch (event.type) {
    case 'quoted':
      return verifyQuote(brief.raw, event.quote, event.span);
    case 'answered':
    case 'confirmed': {
      const reply = replyForTrail(brief, event.replyId);
      if (!reply) return false;
      return verifyQuote(reply.text, event.quote, event.span);
    }
    case 'later': {
      const source = brief.laterRequests?.find((request) => request.id === event.requestId);
      if (!source) return false;
      return verifyQuote(source.text, event.quote, event.span);
    }
    case 'asked':
    case 'overridden':
    case 'snapshotted':
      return true;
    default:
      return false;
  }
}

function verifyChosen(brief: Brief, item: Item): boolean {
  if (!item.chosen) return true;
  const reply =
    brief.replyHistory.find((entry) => entry.id === item.chosen?.replyId) ??
    replyForTrail(brief, item.chosen.replyId);
  if (!reply) return false;
  return verifyQuote(reply.text, item.chosen.quote, item.chosen.span);
}

/**
 * Enforces I1 and I9 across a Brief. In labelled chats/email, every quote must
 * sit inside one client message body and never in a quoted-reply block.
 */
export function verifyBrief(b: Brief): { brief: Brief; dropped: string[] } {
  const dropped: string[] = [];
  const droppedItemIds = new Set<string>();
  const verifiedItems: Item[] = [];
  const labelled = b.format === 'whatsapp' || b.format === 'email';
  const regions = labelled ? clientRegions(b.messages) : null;

  for (const item of b.items) {
    if (!verifyItemQuote(b.raw, item)) {
      dropped.push(item.id);
      droppedItemIds.add(item.id);
      continue;
    }
    if (
      labelled &&
      item.span &&
      !item.manual &&
      (item.kind === 'confirmed' || item.kind === 'unclear') &&
      !isSpanInsideRegions(item.span, regions ?? [])
    ) {
      dropped.push(item.id);
      droppedItemIds.add(item.id);
      continue;
    }

    let nextItem: Item = item;

    if (item.allSpans !== undefined) {
      const validSpans = item.allSpans.filter(
        (span) =>
          isValidSpanTuple(span, b.raw.length) &&
          (!labelled || !regions || isSpanInsideRegions(span, regions)),
      );
      if (validSpans.length !== item.allSpans.length) {
        nextItem = {
          ...nextItem,
          allSpans: validSpans.length > 0 ? validSpans : item.span ? [item.span] : undefined,
        };
      }
    }

    if (item.answer && !verifyAnswerQuote(b, item)) {
      dropped.push(`${item.id}:answer`);
      const { answer: _droppedAnswer, ...rest } = nextItem;
      void _droppedAnswer;
      nextItem = {
        ...rest,
        status: nextItem.kind === 'confirmed' ? 'settled' : 'open',
      };
    }

    if (nextItem.trail) {
      const trail = nextItem.trail.filter((event) => verifyTrailEvent(b, event));
      if (trail.length !== nextItem.trail.length) {
        nextItem = { ...nextItem, trail };
      }
    }

    if (nextItem.chosen && !verifyChosen(b, nextItem)) {
      const { chosen: _droppedChosen, ...rest } = nextItem;
      void _droppedChosen;
      nextItem = rest;
    }

    verifiedItems.push(nextItem);
  }

  const verifiedDeliverables =
    droppedItemIds.size > 0
      ? b.deliverables.filter((d) => !d.sourceItemId || !droppedItemIds.has(d.sourceItemId))
      : b.deliverables;

  const verifiedSnapshots = b.snapshots.map((snapshot) => {
    if (!snapshot.confirmation) return snapshot;
    const reply =
      b.replyHistory.find((entry) => entry.id === snapshot.confirmation?.replyId) ??
      b.replyHistory[b.replyHistory.length - 1];
    if (
      !reply ||
      !verifyQuote(reply.text, snapshot.confirmation.quote, snapshot.confirmation.span)
    ) {
      const { confirmation: _droppedConfirmation, ...rest } = snapshot;
      void _droppedConfirmation;
      return rest;
    }
    return snapshot;
  });

  return {
    brief: {
      ...b,
      items: verifiedItems,
      deliverables: verifiedDeliverables,
      snapshots: verifiedSnapshots,
    },
    dropped,
  };
}
