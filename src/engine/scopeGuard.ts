import { defaultLexicon, stableHash } from './analyze.ts';
import { normalizeCountUnit, parseCountValue, scanRaw } from './scan.ts';
import type { Brief, Item, Lexicon, ScopeGuardItem, ScopeGuardResult } from './types.ts';
import { verifyQuote } from './verify.ts';

export const SCOPE_GUARD_HEADING = 'Not covered by any confirmed line';
export const SCOPE_GUARD_LABEL = 'suggestions';

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'that',
  'this',
  'will',
  'can',
  'add',
  'also',
  'want',
  'need',
  'make',
  'have',
  'your',
  'our',
  'site',
  'web',
]);

const COUNT_EXTRACT_REGEX =
  /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]+(pages?|sections?|screens?|languages?|revisions?)\b/i;

function significantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !STOPWORDS.has(tok));
}

function parseItemCount(text: string): { count: number; unit: string } | null {
  const match = COUNT_EXTRACT_REGEX.exec(text);
  if (!match || !match[1] || !match[2]) return null;
  const count = parseCountValue(match[1]);
  if (count === null) return null;
  return { count, unit: normalizeCountUnit(match[2]) };
}

interface BaselineLine {
  item: Item;
  text: string;
  normalizedLabel: string;
  tokens: Set<string>;
  countInfo: { count: number; unit: string } | null;
  isNounItem: boolean;
}

function buildBaselineLines(brief: Brief, lexicon: Lexicon): BaselineLine[] {
  const nounLabels = new Set(lexicon.deliverableNouns.map((d) => d.label.toLowerCase()));
  const lines: BaselineLine[] = [];

  for (const item of brief.items) {
    if (item.kind === 'confirmed' && item.quote) {
      lines.push({
        item,
        text: item.quote,
        normalizedLabel: item.label.toLowerCase(),
        tokens: new Set(significantTokens(item.quote)),
        countInfo: parseItemCount(item.quote),
        isNounItem: nounLabels.has(item.label.toLowerCase()),
      });
    } else if (item.status === 'settled' && item.answer?.text) {
      lines.push({
        item,
        text: item.answer.text,
        normalizedLabel: item.label.toLowerCase(),
        tokens: new Set(significantTokens(item.answer.text)),
        countInfo: parseItemCount(item.answer.text),
        isNounItem: nounLabels.has(item.label.toLowerCase()),
      });
    }
  }

  return lines;
}

interface ExtractedCandidate {
  id: string;
  label: string;
  quote: string;
  span: [number, number];
  isDeliverableNoun: boolean;
  countInfo: { count: number; unit: string } | null;
}

/**
 * Compares a later client request against confirmed lines and settled answers
 * per Section 7.8.
 */
export function checkScope(
  brief: Brief,
  laterRequest: string,
  lexicon: Lexicon = defaultLexicon,
): ScopeGuardResult {
  if (laterRequest.trim().length === 0) {
    return {
      raw: laterRequest,
      uncovered: [],
      covered: [],
      differences: [],
    };
  }

  const scan = scanRaw(laterRequest, lexicon);
  const candidates: ExtractedCandidate[] = [];

  for (const match of scan.deliverableMatches) {
    candidates.push({
      id: `sg-${stableHash(`noun:${match.label}:${match.span[0]}-${match.span[1]}`)}`,
      label: match.label,
      quote: match.quote,
      span: match.span,
      isDeliverableNoun: true,
      countInfo: null,
    });
  }

  for (const match of scan.riskMatches) {
    const alreadyNounSameSpan = candidates.some(
      (c) => c.span[0] === match.span[0] && c.span[1] === match.span[1],
    );
    if (alreadyNounSameSpan) continue;

    candidates.push({
      id: `sg-${stableHash(`feat:${match.label}:${match.span[0]}-${match.span[1]}`)}`,
      label: match.label,
      quote: match.quote,
      span: match.span,
      isDeliverableNoun: false,
      countInfo: null,
    });
  }

  for (const countFact of scan.explicitCounts) {
    candidates.push({
      id: `sg-${stableHash(`count:${countFact.unit}:${countFact.span[0]}-${countFact.span[1]}`)}`,
      label: countFact.unit,
      quote: countFact.quote,
      span: countFact.span,
      isDeliverableNoun: false,
      countInfo: { count: countFact.count, unit: countFact.unit },
    });
  }

  candidates.sort((a, b) => a.span[0] - b.span[0]);

  const baselines = buildBaselineLines(brief, lexicon);
  const uncovered: ScopeGuardItem[] = [];
  const covered: ScopeGuardItem[] = [];
  const differences: ScopeGuardItem[] = [];

  for (const candidate of candidates) {
    if (!verifyQuote(laterRequest, candidate.quote, candidate.span)) {
      continue;
    }

    // 1. Check count differences (Section 7.8 rule 4)
    if (candidate.countInfo) {
      const differingBase = baselines.find(
        (b) =>
          b.countInfo !== null &&
          b.countInfo.unit === candidate.countInfo?.unit &&
          b.countInfo.count !== candidate.countInfo.count,
      );
      if (differingBase && differingBase.countInfo) {
        differences.push({
          id: candidate.id,
          label: candidate.label,
          quote: candidate.quote,
          span: candidate.span,
          differsFrom: {
            itemId: differingBase.item.id,
            label: differingBase.item.label,
            quote: differingBase.text,
            detail: `differs from confirmed line (${differingBase.text} vs ${candidate.quote})`,
          },
        });
        continue;
      }
    }

    // 2. Check coverage (Section 7.8 rule 2)
    const candLabelLower = candidate.label.toLowerCase();
    const candTokens = significantTokens(candidate.quote);

    let matchedBase: BaselineLine | undefined;
    let matchReason = '';

    // 2a. Same lexicon noun / label
    matchedBase = baselines.find((b) => b.normalizedLabel === candLabelLower);
    if (matchedBase) {
      matchReason = `Matches confirmed ${matchedBase.item.label}`;
    }

    // 2b. Same count and unit
    if (!matchedBase && candidate.countInfo) {
      matchedBase = baselines.find(
        (b) =>
          b.countInfo !== null &&
          b.countInfo.unit === candidate.countInfo?.unit &&
          b.countInfo.count === candidate.countInfo.count,
      );
      if (matchedBase) {
        matchReason = `Matches confirmed count "${matchedBase.text}"`;
      }
    }

    // 2c. Significant token overlap with confirmed quote (or non-noun settled answer)
    if (!matchedBase && candTokens.length > 0) {
      matchedBase = baselines.find((b) => {
        if (candidate.isDeliverableNoun && b.item.kind !== 'confirmed') {
          return false;
        }
        return candTokens.some((tok) => b.tokens.has(tok));
      });
      if (matchedBase) {
        matchReason = `Overlaps with "${matchedBase.text}"`;
      }
    }

    if (matchedBase) {
      covered.push({
        id: candidate.id,
        label: candidate.label,
        quote: candidate.quote,
        span: candidate.span,
        coveredBy: {
          itemId: matchedBase.item.id,
          label: matchedBase.item.label,
          quote: matchedBase.text,
          reason: matchReason,
        },
      });
    } else {
      uncovered.push({
        id: candidate.id,
        label: candidate.label,
        quote: candidate.quote,
        span: candidate.span,
      });
    }
  }

  return {
    raw: laterRequest,
    uncovered,
    covered,
    differences,
  };
}

/**
 * Formats Scope Guard output with the required heading and label,
 * containing zero cost, time, or "out of scope" wording (Invariant I4 / F12).
 */
export function formatScopeGuardText(result: ScopeGuardResult): string {
  const lines: string[] = [`${SCOPE_GUARD_HEADING} (${SCOPE_GUARD_LABEL})`];

  if (result.uncovered.length === 0 && result.differences.length === 0) {
    lines.push('- All detected items match confirmed lines.');
    return lines.join('\n');
  }

  for (const item of result.uncovered) {
    lines.push(`- ${item.label}: "${item.quote}"`);
  }

  for (const diff of result.differences) {
    const detail = diff.differsFrom?.detail ?? 'differs from confirmed line';
    lines.push(`- ${diff.label}: "${diff.quote}" — ${detail}`);
  }

  return lines.join('\n');
}
