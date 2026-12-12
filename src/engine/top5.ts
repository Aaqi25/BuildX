import { rankBlockers } from './rank.ts';
import type { Brief, Item } from './types.ts';

export const TOP5_PREFIX = 'Hi, before I start I need to confirm a few things:';
export const TOP5_SUFFIX = "Thanks, once I have these I'll send you a short summary to confirm.";
export const TOP5_EMPTY_MESSAGE = 'No blocking questions';

export interface Top5Result {
  text: string;
  items: Item[];
  questions: Array<{ itemId: string; label: string; question: string }>;
}

/**
 * Returns up to 5 highest-ranked open blockers from a Brief.
 */
export function getTop5Blockers(brief: Brief): Item[] {
  return rankBlockers(brief.items, 5);
}

/**
 * Assembles the single-paragraph Top-5 client message per Section 5 (F8) & 7.5.
 */
export function formatTop5(brief: Brief): Top5Result {
  const topItems = getTop5Blockers(brief);
  const questions = topItems.map((item) => ({
    itemId: item.id,
    label: item.label,
    question: (item.question?.trim() || item.label).replace(/\s+/g, ' '),
  }));

  if (questions.length === 0) {
    return {
      text: TOP5_EMPTY_MESSAGE,
      items: [],
      questions: [],
    };
  }

  const numbered = questions.map((q, idx) => `${idx + 1}) ${q.question}`).join(' ');

  return {
    text: `${TOP5_PREFIX} ${numbered} ${TOP5_SUFFIX}`,
    items: topItems,
    questions,
  };
}

/**
 * Convenience function returning just the formatted Top-5 message string.
 */
export function buildTop5Message(brief: Brief): string {
  return formatTop5(brief).text;
}
