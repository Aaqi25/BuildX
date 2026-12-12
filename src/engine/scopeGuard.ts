import { defaultLexicon, stableHash } from './analyze.ts';
import { compileLiteralPattern, normalizeCountUnit, parseCountValue, scanRaw } from './scan.ts';
import type {
  Brief,
  CombinedSignal,
  Item,
  Lexicon,
  ScopeGuardItem,
  ScopeGuardResult,
  WordingSignal,
} from './types.ts';
import { verifyQuote } from './verify.ts';

export const SCOPE_GUARD_HEADING = 'Not covered by any confirmed line';
export const SCOPE_GUARD_LABEL = 'suggestions';
export const SCOPE_REPLY_DRAFT_HEADING = 'Draft reply (neutral wording)';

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

const ACTION_VERB_REGEX =
  /\b(?:add|include|build|create|make|change|update|fix|redesign|redo|remove|move|switch|replace|send|write|design|extend|expand)\b/i;

function sentenceSpan(raw: string, start: number, end: number): [number, number] {
  let sentenceStart = start;
  while (sentenceStart > 0 && !/[.!?\n\r]/u.test(raw[sentenceStart - 1] ?? '')) {
    sentenceStart -= 1;
  }
  let sentenceEnd = end;
  while (sentenceEnd < raw.length && !/[.!?\n\r]/u.test(raw[sentenceEnd] ?? '')) {
    sentenceEnd += 1;
  }
  return [sentenceStart, sentenceEnd];
}

/**
 * Finds framing/summary wording in a later request (Section 7.8 addendum).
 * All phrases are literal strings from the active lexicon (I12).
 */
export function extractWordingSignals(laterRequest: string, lexicon: Lexicon): WordingSignal[] {
  const signals: WordingSignal[] = [];
  const seen = new Set<string>();
  for (const creep of lexicon.creepPhrases ?? []) {
    const regex = compileLiteralPattern(creep.phrase);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(laterRequest)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const key = `${start}-${end}`;
      if (seen.has(key)) continue;
      if (creep.requiresActionVerb) {
        const window = laterRequest.slice(end, Math.min(laterRequest.length, end + 60));
        if (!ACTION_VERB_REGEX.test(window)) continue;
      }
      seen.add(key);
      signals.push({
        id: `signal-${stableHash(`${creep.id}:${start}-${end}`)}`,
        phrase: creep.phrase,
        kind: creep.kind,
        note: creep.note,
        quote: laterRequest.slice(start, end),
        span: [start, end],
        sentenceSpan: sentenceSpan(laterRequest, start, end),
      });
      if (match[0].length === 0) break;
    }
  }
  return signals.sort((a, b) => a.span[0] - b.span[0]);
}

function overlaps(a: [number, number], b: [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

function buildCombined(
  brief: Brief,
  signals: WordingSignal[],
  uncovered: ScopeGuardItem[],
  differences: ScopeGuardItem[],
  laterRequest: string,
): CombinedSignal[] {
  const items: CombinedSignal[] = [];
  const settled = brief.items.filter(
    (item) => item.status === 'settled' || item.kind === 'confirmed',
  );

  for (const signal of signals) {
    const nearby = [...uncovered, ...differences].find(
      (item) => overlaps(item.span, signal.sentenceSpan) || overlaps(item.span, signal.span),
    );
    let reopenSettled: CombinedSignal['reopenSettled'];
    if (signal.kind === 'reopen' && settled.length > 0) {
      const sentence = laterRequest
        .slice(signal.sentenceSpan[0], signal.sentenceSpan[1])
        .toLowerCase();
      const match = settled.find((item) => sentence.includes(item.label.toLowerCase()));
      const chosen = match ?? settled[0];
      if (chosen) {
        reopenSettled = { itemId: chosen.id, label: chosen.label };
      }
    }
    items.push({
      id: `combined-${signal.id}`,
      signals: [signal],
      item: nearby ?? {
        id: `signal-only-${signal.id}`,
        label: signal.phrase,
        quote: signal.quote,
        span: signal.span,
      },
      itemKind: nearby && differences.some((d) => d.id === nearby.id) ? 'difference' : 'uncovered',
      note: signal.note,
      ...(reopenSettled ? { reopenSettled } : {}),
    });
  }
  return items;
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
      signals: [],
      combined: [],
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

  const signals = extractWordingSignals(laterRequest, lexicon);
  return {
    raw: laterRequest,
    uncovered,
    covered,
    differences,
    signals,
    combined: buildCombined(brief, signals, uncovered, differences, laterRequest),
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
  } else {
    for (const item of result.uncovered) {
      lines.push(`- ${item.label}: "${item.quote}"`);
    }

    for (const diff of result.differences) {
      const detail = diff.differsFrom?.detail ?? 'differs from confirmed line';
      lines.push(`- ${diff.label}: "${diff.quote}" — ${detail}`);
    }
  }

  if (result.signals.length > 0) {
    lines.push('');
    lines.push('Wording signals (not conclusions):');
    for (const signal of result.signals) {
      lines.push(`- "${signal.quote}" — ${signal.note}`);
    }
  }

  return lines.join('\n');
}

/**
 * Builds a neutral reply draft for a later request. It asks questions and
 * never asserts scope, cost, time, or authority (I11, I13).
 */
export function buildScopeReplyDraft(result: ScopeGuardResult): string {
  const lines: string[] = ['Thanks for the update. Before I change anything, could you confirm:'];
  const seen = new Set<string>();

  for (const item of [...result.uncovered, ...result.differences]) {
    const key = `item:${item.label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`- Is "${item.quote}" part of what we already confirmed, or a separate new item?`);
  }

  for (const signal of result.signals) {
    if (signal.kind !== 'minimizer' && signal.kind !== 'reopen') continue;
    const key = `signal:${signal.kind}:${signal.phrase.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(
      `- When you say "${signal.phrase}", should I treat it as a change to a confirmed line?`,
    );
  }

  if (lines.length === 1) {
    lines.push('- Do any of these items change what we already confirmed?');
  }

  lines.push('Once you confirm, I will update the brief to match.');
  return lines.join('\n');
}
