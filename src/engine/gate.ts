import { rankBlockers } from './rank.ts';
import type { Brief, Item } from './types.ts';

/**
 * Returns open blockers in priority order (Section 7.7).
 * Blockers are items of kind `unclear` or `missing` whose status is not `settled`.
 */
export function blockers(brief: Brief): Item[] {
  return rankBlockers(brief.items);
}

/**
 * Ready to quote when no open blockers remain (Section 7.7).
 */
export function isReadyToQuote(brief: Brief): boolean {
  return blockers(brief).length === 0;
}

/**
 * Formats the Ready-to-quote gate bar label (Section 5 F10).
 * Never returns percentages or scores.
 */
export function formatGateLabel(brief: Brief): string {
  const open = blockers(brief);
  if (open.length === 0) {
    return 'Ready to quote';
  }
  const noun = open.length === 1 ? 'blocker' : 'blockers';
  return `Not ready: ${open.length} open ${noun}`;
}
