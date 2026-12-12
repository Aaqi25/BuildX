import type { DeliverableNounEntry, EssentialEntry, Lexicon, RiskWordEntry } from './types.ts';

export interface RawSpanMatch {
  label: string;
  quote: string;
  span: [number, number];
}

export interface MergedRiskMatch {
  entry: RiskWordEntry;
  label: string;
  quote: string;
  span: [number, number];
  matchCount: number;
  allSpans: [number, number][];
}

export interface MergedDeliverableMatch {
  entry: DeliverableNounEntry;
  label: string;
  quote: string;
  span: [number, number];
  matchCount: number;
  allSpans: [number, number][];
}

export interface EssentialConfirmation {
  entry: EssentialEntry;
  label: string;
  quote: string;
  span: [number, number];
}

export interface ExplicitCountFact {
  count: number;
  unit: string;
  quote: string;
  span: [number, number];
}

export interface ExplicitDateFact {
  quote: string;
  span: [number, number];
}

export interface ScanResult {
  riskMatches: MergedRiskMatch[];
  deliverableMatches: MergedDeliverableMatch[];
  essentialConfirmations: EssentialConfirmation[];
  explicitCounts: ExplicitCountFact[];
  explicitDates: ExplicitDateFact[];
}

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

export function parseCountValue(token: string): number | null {
  const lower = token.trim().toLowerCase();
  if (/^\d+$/.test(lower)) {
    const parsed = Number.parseInt(lower, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return NUMBER_WORDS[lower] ?? null;
}

export function normalizeCountUnit(rawUnit: string): string {
  const lower = rawUnit.trim().toLowerCase();
  if (lower.endsWith('s')) {
    return lower;
  }
  return `${lower}s`;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Unicode-aware literal phrase matcher used for all lexicon phrases (I12).
 * Phrases are escaped and never treated as patterns supplied by users.
 */
export function compileLiteralPattern(pattern: string): RegExp {
  const escaped = escapeRegExp(pattern.trim()).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${escaped}(?![\\p{L}\\p{M}\\p{N}_])`, 'giu');
}

function isInsideAllowedRegions(
  start: number,
  end: number,
  allowedRegions: Array<[number, number]> | undefined,
): boolean {
  if (!allowedRegions) return true;
  return allowedRegions.some(
    ([regionStart, regionEnd]) => start >= regionStart && end <= regionEnd,
  );
}

function collectUrlRanges(raw: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const urlRegex = /https?:\/\/[^\s<>()]+/gi;
  let match: RegExpExecArray | null;
  while ((match = urlRegex.exec(raw)) !== null) {
    ranges.push([match.index, match.index + match[0].length]);
  }
  return ranges;
}

function isInsideRanges(start: number, end: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([rStart, rEnd]) => start >= rStart && end <= rEnd);
}

function spansOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

interface PositionedSpan {
  span: [number, number];
}

function resolveSameCategoryOverlaps<T extends PositionedSpan>(matches: T[]): T[] {
  const sorted = [...matches].sort((a, b) => {
    const lenDiff = b.span[1] - b.span[0] - (a.span[1] - a.span[0]);
    if (lenDiff !== 0) {
      return lenDiff;
    }
    return a.span[0] - b.span[0];
  });

  const kept: T[] = [];
  for (const candidate of sorted) {
    const overlapsExisting = kept.some((existing) =>
      spansOverlap(candidate.span[0], candidate.span[1], existing.span[0], existing.span[1]),
    );
    if (!overlapsExisting) {
      kept.push(candidate);
    }
  }

  return kept.sort((a, b) => a.span[0] - b.span[0]);
}

export function extractExplicitCounts(
  raw: string,
  allowedRegions?: Array<[number, number]>,
): ExplicitCountFact[] {
  if (raw.length === 0) return [];
  const urlRanges = collectUrlRanges(raw);
  const regex =
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]+(pages?|sections?|screens?|languages?|revisions?)\b/gi;

  const facts: ExplicitCountFact[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const numToken = match[1];
    const unitToken = match[2];
    if (!numToken || !unitToken) continue;
    const start = match.index;
    const end = start + match[0].length;
    if (
      end <= start ||
      isInsideRanges(start, end, urlRanges) ||
      !isInsideAllowedRegions(start, end, allowedRegions)
    )
      continue;
    const count = parseCountValue(numToken);
    if (count === null) continue;
    facts.push({
      count,
      unit: normalizeCountUnit(unitToken),
      quote: raw.slice(start, end),
      span: [start, end],
    });
  }

  return resolveSameCategoryOverlaps(facts);
}

export function extractExplicitDates(
  raw: string,
  allowedRegions?: Array<[number, number]>,
): ExplicitDateFact[] {
  if (raw.length === 0) return [];
  const urlRanges = collectUrlRanges(raw);
  const patterns = [
    /\b(?:by|before|until)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/gi,
    /\bin\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:days?|weeks?|months?)\b/gi,
    /\bdeadline\s*(?:is|:)?\s*(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/gi,
  ];

  const facts: ExplicitDateFact[] = [];
  for (const regex of patterns) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(raw)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (
        end > start &&
        !isInsideRanges(start, end, urlRanges) &&
        isInsideAllowedRegions(start, end, allowedRegions)
      ) {
        facts.push({
          quote: raw.slice(start, end),
          span: [start, end],
        });
      }
    }
  }

  return resolveSameCategoryOverlaps(facts);
}

/**
 * Scans raw client text against the lexicon using case-insensitive, word-bounded regexes.
 * All returned quotes are verbatim slices `raw.slice(start, end)`.
 */
export function scanRaw(
  raw: string,
  lexicon: Lexicon,
  allowedRegions?: Array<[number, number]>,
): ScanResult {
  if (raw.length === 0) {
    return {
      riskMatches: [],
      deliverableMatches: [],
      essentialConfirmations: [],
      explicitCounts: [],
      explicitDates: [],
    };
  }

  const urlRanges = collectUrlRanges(raw);

  interface RawRiskHit extends PositionedSpan {
    entry: RiskWordEntry;
    quote: string;
  }
  const rawRiskHits: RawRiskHit[] = [];
  for (const entry of lexicon.riskWords) {
    for (const pattern of entry.patterns) {
      const regex = compileLiteralPattern(pattern);
      let match: RegExpExecArray | null;
      while ((match = regex.exec(raw)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if (
          end > start &&
          !isInsideRanges(start, end, urlRanges) &&
          isInsideAllowedRegions(start, end, allowedRegions)
        ) {
          rawRiskHits.push({
            entry,
            quote: raw.slice(start, end),
            span: [start, end],
          });
        }
        if (match[0].length === 0) {
          regex.lastIndex += 1;
        }
      }
    }
  }

  interface RawDelivHit extends PositionedSpan {
    entry: DeliverableNounEntry;
    quote: string;
  }
  const rawDelivHits: RawDelivHit[] = [];
  for (const entry of lexicon.deliverableNouns) {
    for (const pattern of entry.patterns) {
      const regex = compileLiteralPattern(pattern);
      let match: RegExpExecArray | null;
      while ((match = regex.exec(raw)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if (
          end > start &&
          !isInsideRanges(start, end, urlRanges) &&
          isInsideAllowedRegions(start, end, allowedRegions)
        ) {
          rawDelivHits.push({
            entry,
            quote: raw.slice(start, end),
            span: [start, end],
          });
        }
        if (match[0].length === 0) {
          regex.lastIndex += 1;
        }
      }
    }
  }

  const dedupedDelivHits = resolveSameCategoryOverlaps(rawDelivHits);
  const dedupedRiskHits = resolveSameCategoryOverlaps(rawRiskHits);

  // Cross-category longest-match suppression (e.g. "online store" > "store", "mobile app" > "mobile").
  const filteredDelivHits = dedupedDelivHits.filter((deliv) => {
    const delivLen = deliv.span[1] - deliv.span[0];
    return !dedupedRiskHits.some(
      (risk) =>
        spansOverlap(deliv.span[0], deliv.span[1], risk.span[0], risk.span[1]) &&
        risk.span[1] - risk.span[0] > delivLen,
    );
  });

  const filteredRiskHits = dedupedRiskHits.filter((risk) => {
    const riskLen = risk.span[1] - risk.span[0];
    return !filteredDelivHits.some(
      (deliv) =>
        spansOverlap(risk.span[0], risk.span[1], deliv.span[0], deliv.span[1]) &&
        deliv.span[1] - deliv.span[0] > riskLen,
    );
  });

  const riskGroups = new Map<string, MergedRiskMatch>();
  for (const hit of filteredRiskHits) {
    const existing = riskGroups.get(hit.entry.id);
    if (!existing) {
      riskGroups.set(hit.entry.id, {
        entry: hit.entry,
        label: hit.entry.label,
        quote: hit.quote,
        span: hit.span,
        matchCount: 1,
        allSpans: [hit.span],
      });
    } else {
      existing.matchCount += 1;
      existing.allSpans.push(hit.span);
    }
  }

  const delivGroups = new Map<string, MergedDeliverableMatch>();
  for (const hit of filteredDelivHits) {
    const existing = delivGroups.get(hit.entry.id);
    if (!existing) {
      delivGroups.set(hit.entry.id, {
        entry: hit.entry,
        label: hit.entry.label,
        quote: hit.quote,
        span: hit.span,
        matchCount: 1,
        allSpans: [hit.span],
      });
    } else {
      existing.matchCount += 1;
      existing.allSpans.push(hit.span);
    }
  }

  const essentialConfirmations: EssentialConfirmation[] = [];
  for (const entry of lexicon.essentials) {
    interface RawEssHit extends PositionedSpan {
      quote: string;
    }
    const candidates: RawEssHit[] = [];
    for (const patternStr of entry.confirmPatterns) {
      const regex = new RegExp(patternStr, 'gi');
      let match: RegExpExecArray | null;
      while ((match = regex.exec(raw)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if (
          end > start &&
          !isInsideRanges(start, end, urlRanges) &&
          isInsideAllowedRegions(start, end, allowedRegions)
        ) {
          candidates.push({
            quote: raw.slice(start, end),
            span: [start, end],
          });
        }
        if (match[0].length === 0) {
          regex.lastIndex += 1;
        }
      }
    }
    const resolved = resolveSameCategoryOverlaps(candidates);
    const first = resolved[0];
    if (first) {
      essentialConfirmations.push({
        entry,
        label: entry.label,
        quote: first.quote,
        span: first.span,
      });
    }
  }

  return {
    riskMatches: Array.from(riskGroups.values()),
    deliverableMatches: Array.from(delivGroups.values()),
    essentialConfirmations,
    explicitCounts: extractExplicitCounts(raw, allowedRegions),
    explicitDates: extractExplicitDates(raw, allowedRegions),
  };
}
