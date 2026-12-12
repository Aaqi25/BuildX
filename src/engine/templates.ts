import { rankBlockers } from './rank.ts';
import type { Brief, Item } from './types.ts';

export const NUDGE_PREFIX =
  'Hi — I want to keep our confirmed lines accurate, so could you confirm these open points:';
export const NUDGE_SUFFIX =
  'Once I have these, I will update the brief and send it back for a quick check.';
export const NUDGE_NOTHING_OPEN =
  'Thanks — I have what I need for now. I will send the next version shortly.';
export const PUSHBACK_REPLY =
  'Thanks for flagging that. I am not pushing back on the idea — I only want to keep the confirmed lines accurate. Could you point to which line this changes, or confirm it as a separate item?';

function openBlockers(brief: Brief, limit: number): Item[] {
  return rankBlockers(brief.items)
    .filter((item) => item.status === 'open' || item.status === 'partial')
    .slice(0, limit);
}

/**
 * Builds a plain, friendly follow-up listing open questions.
 * No cost, deadline, or authority claims (I11, I13).
 */
export function buildNudgeMessage(brief: Brief, limit = 5): string {
  const open = openBlockers(brief, limit);
  if (open.length === 0) {
    return NUDGE_NOTHING_OPEN;
  }
  const lines = [NUDGE_PREFIX];
  open.forEach((item, index) => {
    lines.push(`${index + 1}) ${item.question ?? item.label}`);
  });
  lines.push(NUDGE_SUFFIX);
  return lines.join(' ');
}

/**
 * Neutral response to a minimising pushback. It asks for the exact change
 * instead of arguing about size or effort (I11).
 */
export function buildPushbackReply(): string {
  return PUSHBACK_REPLY;
}

export function buildBlockerNudge(item: Item): string {
  const question = item.question ?? item.label;
  return `Thanks — I want to make sure I understood "${item.label}". ${question}`;
}
