import type { Brief, Item } from './types.ts';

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

/**
 * Enforces Invariant I1 (Quote integrity) across all items in a Brief.
 * Drops items failing quote verification (along with their sourced deliverables),
 * and strips any answer whose quote fails verification against replyHistory.
 */
export function verifyBrief(b: Brief): { brief: Brief; dropped: string[] } {
  const dropped: string[] = [];
  const droppedItemIds = new Set<string>();
  const verifiedItems: Item[] = [];

  for (const item of b.items) {
    if (!verifyItemQuote(b.raw, item)) {
      dropped.push(item.id);
      droppedItemIds.add(item.id);
      continue;
    }

    let nextItem: Item = item;

    if (item.allSpans !== undefined) {
      const validSpans = item.allSpans.filter((span) => isValidSpanTuple(span, b.raw.length));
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

    verifiedItems.push(nextItem);
  }

  const verifiedDeliverables =
    droppedItemIds.size > 0
      ? b.deliverables.filter((d) => !d.sourceItemId || !droppedItemIds.has(d.sourceItemId))
      : b.deliverables;

  return {
    brief: {
      ...b,
      items: verifiedItems,
      deliverables: verifiedDeliverables,
    },
    dropped,
  };
}
