import { defaultLexicon } from './analyze.ts';
import { stableHash } from './hash.ts';
import { rankBlockers } from './rank.ts';
import { normalizeCountUnit, parseCountValue } from './scan.ts';
import type { AnswerEvaluation, AnswerType, Brief, Item, Lexicon, Status } from './types.ts';
import { verifyBrief } from './verify.ts';

interface TextSegment {
  text: string;
  start: number;
  end: number;
  number?: number;
}

interface TypedMatch {
  text: string;
  span: [number, number];
  normalized: string;
  numericValue?: number;
  unit?: string;
  negated?: boolean;
  vague?: boolean;
}

const ASAP_REGEX = /\b(?:asap|as\s+soon\s+as\s+possible)\b/i;

const DATE_VALUE_PATTERNS = [
  /\b(?:tomorrow|today|tonight)\b/gi,
  /\b(?:(?:by|before|until|on)\s+)?(?:\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/gi,
  /\b(?:(?:by|before|until|on|next|this)\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
  /\b(?:in|within)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:days?|weeks?|months?)\b/gi,
];

const VAGUE_DATE_REGEX =
  /\b(?:(?:next|this|last)\s+(?:week|month|year|weekend)|soon|later|sometime|someday)\b/gi;

const SAME_AS_BEFORE_REGEX =
  /\b(?:same as before|same as last time|like before|as before|same as last)\b/i;

const COUNT_UNIT_REGEX =
  /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]+(pages?|sections?|screens?|users?|visitors?|products?|languages?|revisions?)\b/gi;

const PAGE_LIST_LABEL_REGEX = /\bpages?\s*:\s*([a-z0-9][a-z0-9\s,/&-]{1,120}?)(?=[.!?\n;]|$)/gi;

const PAGE_COMMA_LIST_REGEX =
  /\b(?:home|about|services?|contact|pricing|faq|blog|shop|store|portfolio|login|signup|sign-up|team|gallery|testimonials?)(?:\s*,\s*(?:and\s+)?(?:home|about|services?|contact|pricing|faq|blog|shop|store|portfolio|login|signup|sign-up|team|gallery|testimonials?))+\b/gi;

const PERSON_PATTERNS = [
  /\b(?:i|we)(?:'ll|\s+will|\s+can|\s+am\s+going\s+to)\s+(?:send|provide|write|supply|share|prepare|give|upload|deliver)\b[^.!?\n]*/gi,
  /\b(?:our\s+team|my\s+team|marketing|copywriter|designer|[A-Z][a-z]+)\s+(?:will|can)\s+(?:send|provide|write|supply|share|prepare|give|upload|deliver)\b[^.!?\n]*/g,
  /\b(?:content\s+owner|owner)\s*:\s*[^.!?\n]+/gi,
];

const CRITERIA_CONDITION_REGEX =
  /\b(?:done\s+when|finished\s+when|ready\s+when|approved\s+by|should\s+be\s+able\s+to|must\s+be\s+able\s+to|must\s+include|considered\s+complete\s+when|acceptance\s+criteria|signs?\s+off|signed\s+off|works\s+when)\b/i;

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'you',
  'your',
  'what',
  'which',
  'who',
  'when',
  'where',
  'how',
  'must',
  'will',
  'can',
  'are',
  'this',
  'that',
  'with',
  'from',
  'into',
  'need',
  'want',
  'like',
  'true',
  'each',
  'about',
  'example',
  'have',
  'any',
  'does',
  'part',
  'many',
  'they',
  'between',
  'should',
  'actually',
  'consider',
  'definition',
]);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitNumberedSegments(reply: string): TextSegment[] | null {
  const markerRegex = /(?:^|[\r\n]|\s)(?:Q(\d{1,2})[).:\s]|(\d{1,2})[).])\s+/gi;
  const markers: Array<{ num: number; markerStart: number; bodyStart: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = markerRegex.exec(reply)) !== null) {
    const numStr = match[1] ?? match[2];
    if (!numStr) continue;
    const num = Number.parseInt(numStr, 10);
    if (num < 1 || num > 20) continue;
    markers.push({
      num,
      markerStart: match.index,
      bodyStart: match.index + match[0].length,
    });
  }

  if (markers.length === 0) return null;

  const segments: TextSegment[] = [];
  for (let i = 0; i < markers.length; i++) {
    const curr = markers[i];
    if (!curr) continue;
    const next = markers[i + 1];
    const end = next ? next.markerStart : reply.length;
    segments.push({
      number: curr.num,
      start: curr.bodyStart,
      end,
      text: reply.slice(curr.bodyStart, end),
    });
  }
  return segments;
}

function splitSentenceSegments(reply: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const regex = /[^.!?\r\n;]+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(reply)) !== null) {
    const rawSeg = match[0];
    if (rawSeg.trim().length === 0) continue;
    const leadingTrim = rawSeg.length - rawSeg.trimStart().length;
    const trailingTrim = rawSeg.length - rawSeg.trimEnd().length;
    const start = match.index + leadingTrim;
    const end = match.index + rawSeg.length - trailingTrim;
    segments.push({
      start,
      end,
      text: reply.slice(start, end),
    });
  }
  return segments;
}

function tokenizeKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !STOPWORDS.has(tok));
}

function getItemKeywords(item: Item): string[] {
  const combined = `${item.label} ${item.question ?? ''}`;
  return Array.from(new Set(tokenizeKeywords(combined)));
}

function hasTopicOverlap(segmentText: string, item: Item): boolean {
  const segTokens = new Set(tokenizeKeywords(segmentText));
  const itemKeywords = getItemKeywords(item);
  return itemKeywords.some((kw) => segTokens.has(kw));
}

function findDeflectionMatch(
  reply: string,
  seg: TextSegment,
  patterns: readonly string[],
): { text: string; span: [number, number] } | null {
  for (const pattern of patterns) {
    const escaped = escapeRegExp(pattern).replace(/\s+/g, '\\s+');
    const regex = new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`, 'i');
    const match = regex.exec(seg.text);
    if (match) {
      const start = seg.start + match.index;
      const end = start + match[0].length;
      return {
        text: reply.slice(start, end),
        span: [start, end],
      };
    }
  }
  return null;
}

function normalizeDateValue(rawDate: string): string {
  return rawDate
    .toLowerCase()
    .replace(/^(?:by|before|until|on|next|this)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTypedValue(
  reply: string,
  seg: TextSegment,
  answerType: AnswerType | undefined,
  allowBareNumber: boolean,
): TypedMatch | null {
  if (!answerType) return null;

  if (answerType === 'date') {
    let best: { start: number; end: number; text: string } | null = null;
    for (const pattern of DATE_VALUE_PATTERNS) {
      pattern.lastIndex = 0;
      const match = pattern.exec(seg.text);
      if (match) {
        const start = seg.start + match.index;
        const end = start + match[0].length;
        const text = reply.slice(start, end);
        if (ASAP_REGEX.test(text)) continue;
        if (!best || text.length > best.text.length) {
          best = { start, end, text };
        }
      }
    }
    if (best) {
      const localStart = best.start - seg.start;
      VAGUE_DATE_REGEX.lastIndex = 0;
      return {
        text: best.text,
        span: [best.start, best.end],
        normalized: normalizeDateValue(best.text),
        vague: VAGUE_DATE_REGEX.test(best.text),
        negated: hasNegatedDate(localStart, seg.text),
      };
    }
    return null;
  }

  if (answerType === 'count') {
    PAGE_LIST_LABEL_REGEX.lastIndex = 0;
    const labelMatch = PAGE_LIST_LABEL_REGEX.exec(seg.text);
    if (labelMatch) {
      const start = seg.start + labelMatch.index;
      const end = start + labelMatch[0].length;
      const text = reply.slice(start, end);
      const listPart = labelMatch[1] ?? '';
      const listCount = listPart
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean).length;
      return {
        text,
        span: [start, end],
        normalized: text.toLowerCase().replace(/\s+/g, ' ').trim(),
        numericValue: listCount > 1 ? listCount : undefined,
        unit: 'pages',
      };
    }

    COUNT_UNIT_REGEX.lastIndex = 0;
    const countMatch = COUNT_UNIT_REGEX.exec(seg.text);
    if (countMatch && countMatch[1] && countMatch[2]) {
      const start = seg.start + countMatch.index;
      const end = start + countMatch[0].length;
      const text = reply.slice(start, end);
      const numericValue = parseCountValue(countMatch[1]) ?? undefined;
      const unit = normalizeCountUnit(countMatch[2]);
      return {
        text,
        span: [start, end],
        normalized: `${numericValue ?? countMatch[1]} ${unit}`,
        numericValue,
        unit,
      };
    }

    PAGE_COMMA_LIST_REGEX.lastIndex = 0;
    const commaMatch = PAGE_COMMA_LIST_REGEX.exec(seg.text);
    if (commaMatch) {
      const start = seg.start + commaMatch.index;
      const end = start + commaMatch[0].length;
      const text = reply.slice(start, end);
      const listCount = text
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean).length;
      return {
        text,
        span: [start, end],
        normalized: text.toLowerCase().replace(/\s+/g, ' ').trim(),
        numericValue: listCount,
        unit: 'pages',
      };
    }

    if (allowBareNumber) {
      const bareMatch = /\b(\d+)\b/.exec(seg.text);
      if (bareMatch && bareMatch[1]) {
        const start = seg.start + bareMatch.index;
        const end = start + bareMatch[0].length;
        const text = reply.slice(start, end);
        return {
          text,
          span: [start, end],
          normalized: text,
          numericValue: Number.parseInt(bareMatch[1], 10),
        };
      }
    }

    return null;
  }

  if (answerType === 'person') {
    for (const pattern of PERSON_PATTERNS) {
      pattern.lastIndex = 0;
      const match = pattern.exec(seg.text);
      if (match) {
        const start = seg.start + match.index;
        const end = start + match[0].length;
        const text = reply.slice(start, end).trimEnd();
        const trimmedEnd = start + text.length;
        return {
          text: reply.slice(start, trimmedEnd),
          span: [start, trimmedEnd],
          normalized: text.toLowerCase().replace(/\s+/g, ' ').trim(),
        };
      }
    }
    return null;
  }

  if (answerType === 'criteria') {
    // Check bullet list (>= 2 lines starting with -, *, or bullet)
    const lines = seg.text.split(/\r?\n/);
    const bulletLines = lines.filter((l) => /^\s*[-*•]\s+\S+/.test(l));
    if (bulletLines.length >= 2) {
      const trimmed = seg.text.trim();
      const offset = seg.text.indexOf(trimmed);
      const start = seg.start + (offset >= 0 ? offset : 0);
      const end = start + trimmed.length;
      return {
        text: reply.slice(start, end),
        span: [start, end],
        normalized: trimmed.toLowerCase().replace(/\s+/g, ' '),
      };
    }

    // Check >= 8 words with a verifiable condition
    const words = seg.text.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 8 && CRITERIA_CONDITION_REGEX.test(seg.text)) {
      const trimmed = seg.text.trim();
      const offset = seg.text.indexOf(trimmed);
      const start = seg.start + (offset >= 0 ? offset : 0);
      const end = start + trimmed.length;
      return {
        text: reply.slice(start, end),
        span: [start, end],
        normalized: trimmed.toLowerCase().replace(/\s+/g, ' '),
      };
    }

    return null;
  }

  return null;
}

function getBaselineValuesForItem(
  item: Item,
  allItems: readonly Item[],
): Array<{ text: string; numericValue?: number; unit?: string }> {
  const baselines: Array<{
    text: string;
    numericValue?: number;
    unit?: string;
  }> = [];

  const relevantItems = allItems.filter(
    (other) =>
      other.id === item.id ||
      (other.kind === 'confirmed' &&
        other.answerType !== undefined &&
        other.answerType === item.answerType &&
        other.label.toLowerCase() === item.label.toLowerCase()),
  );

  for (const rel of relevantItems) {
    const candidateTexts: string[] = [];
    if (rel.kind === 'confirmed' && rel.quote) {
      candidateTexts.push(rel.quote);
    }
    if (rel.status === 'settled' && rel.answer?.text) {
      candidateTexts.push(rel.answer.text);
    }

    for (const txt of candidateTexts) {
      if (item.answerType === 'count') {
        COUNT_UNIT_REGEX.lastIndex = 0;
        const m = COUNT_UNIT_REGEX.exec(txt);
        if (m && m[1] && m[2]) {
          baselines.push({
            text: txt,
            numericValue: parseCountValue(m[1]) ?? undefined,
            unit: normalizeCountUnit(m[2]),
          });
        } else {
          baselines.push({ text: txt });
        }
      } else {
        baselines.push({ text: txt });
      }
    }
  }

  return baselines;
}

function conflictsWithBaseline(
  item: Item,
  typed: TypedMatch,
  allItems: readonly Item[],
): string | null {
  const baselines = getBaselineValuesForItem(item, allItems);
  for (const base of baselines) {
    if (item.answerType === 'count') {
      if (
        base.numericValue !== undefined &&
        typed.numericValue !== undefined &&
        (!base.unit || !typed.unit || base.unit === typed.unit)
      ) {
        if (base.numericValue !== typed.numericValue) {
          return `Conflicts with "${base.text}"`;
        }
      }
    } else if (item.answerType === 'date') {
      const baseNorm = normalizeDateValue(base.text);
      if (baseNorm !== typed.normalized) {
        return `Conflicts with "${base.text}"`;
      }
    } else if (item.answerType === 'person') {
      const baseNorm = base.text.toLowerCase().replace(/\s+/g, ' ').trim();
      const baseFirstPerson = /^(?:i|we)\b/.test(baseNorm);
      const newFirstPerson = /^(?:i|we)\b/.test(typed.normalized);
      if (baseFirstPerson !== newFirstPerson) {
        return `Conflicts with "${base.text}"`;
      }
    }
  }
  return null;
}

function findChoiceMatch(
  replyText: string,
  item: Item,
): { key: string; text: string; span: [number, number] } | null {
  if (!item.options || item.options.length === 0) return null;
  const trimmed = replyText.trim();
  if (trimmed.length === 0) return null;
  const match = /^(?:option\s*)?([A-E])(?:[).:-]\s*([\s\S]*))?$/i.exec(trimmed);
  if (!match || !match[1]) return null;
  const key = match[1].toUpperCase();
  if (!item.options.some((option) => option.key === key)) return null;
  const start = replyText.indexOf(trimmed);
  return { key, text: trimmed, span: [start, start + trimmed.length] };
}

function hasNegatedDate(dateStartInSeg: number, segText: string): boolean {
  const prefix = segText.slice(Math.max(0, dateStartInSeg - 24), dateStartInSeg);
  return /\b(?:not|no|never|without|don't|do not|isn't|is not)\b[^.!?\n]*$/i.test(prefix);
}

function evaluateSegmentForItem(
  item: Item,
  replyText: string,
  segments: TextSegment[],
  allItems: readonly Item[],
  lexicon: Lexicon,
  allowBareNumber: boolean,
): AnswerEvaluation {
  const choice = findChoiceMatch(replyText, item);
  if (choice) {
    return {
      itemId: item.id,
      status: 'settled',
      reason: `Chosen option ${choice.key}`,
      matchedText: choice.text,
      matchedSpan: choice.span,
      chosenKey: choice.key,
    };
  }

  // 1. Check for typed value across candidate segments
  for (const seg of segments) {
    const typed = extractTypedValue(replyText, seg, item.answerType, allowBareNumber);
    if (typed) {
      if (typed.vague) continue;
      if (typed.negated) continue;
      const conflictReason = conflictsWithBaseline(item, typed, allItems);
      if (conflictReason) {
        return {
          itemId: item.id,
          status: 'conflicts',
          reason: conflictReason,
          matchedText: typed.text,
          matchedSpan: typed.span,
        };
      }
      return {
        itemId: item.id,
        status: 'settled',
        reason: `Settled by "${typed.text}"`,
        matchedText: typed.text,
        matchedSpan: typed.span,
      };
    }
  }

  // "Same as before" is not a concrete new value
  if (item.answerType === 'date') {
    for (const seg of segments) {
      SAME_AS_BEFORE_REGEX.lastIndex = 0;
      const same = SAME_AS_BEFORE_REGEX.exec(seg.text);
      if (same) {
        const start = seg.start + same.index;
        return {
          itemId: item.id,
          status: 'partial',
          reason: 'Refers to an earlier date without restating it',
          matchedText: replyText.slice(start, start + same[0].length),
          matchedSpan: [start, start + same[0].length],
        };
      }
    }
  }

  // Confirmed items only transition when a conflicting value is found
  if (item.kind === 'confirmed') {
    return {
      itemId: item.id,
      status: item.status,
      reason: 'No conflicting answer in reply',
    };
  }

  // 2. Check topic-relevant segments first for deflection or partial
  const topicSegments = segments.filter((seg) => hasTopicOverlap(seg.text, item));
  for (const seg of topicSegments) {
    const deflection = findDeflectionMatch(replyText, seg, lexicon.deflectionPatterns);
    if (deflection) {
      return {
        itemId: item.id,
        status: 'deflected',
        reason: `Deflected with "${deflection.text}"`,
        matchedText: deflection.text,
        matchedSpan: deflection.span,
      };
    }
  }

  if (topicSegments.length > 0 && topicSegments[0]) {
    const firstTopic = topicSegments[0];
    return {
      itemId: item.id,
      status: 'partial',
      reason: 'References topic without a concrete value',
      matchedText: firstTopic.text,
      matchedSpan: [firstTopic.start, firstTopic.end],
    };
  }

  // 3. Check unscoped deflections (sentences not targeting another item's topic)
  const otherItems = allItems.filter((other) => other.id !== item.id);
  for (const seg of segments) {
    const deflection = findDeflectionMatch(replyText, seg, lexicon.deflectionPatterns);
    if (!deflection) continue;

    // Date-specific ASAP always deflects date items
    if (item.answerType === 'date' && ASAP_REGEX.test(deflection.text)) {
      return {
        itemId: item.id,
        status: 'deflected',
        reason: `Deflected with "${deflection.text}"`,
        matchedText: deflection.text,
        matchedSpan: deflection.span,
      };
    }

    const claimedByOtherTopic = otherItems.some((other) => hasTopicOverlap(seg.text, other));
    if (!claimedByOtherTopic) {
      return {
        itemId: item.id,
        status: 'deflected',
        reason: `Deflected with "${deflection.text}"`,
        matchedText: deflection.text,
        matchedSpan: deflection.span,
      };
    }
  }

  return {
    itemId: item.id,
    status: 'open',
    reason: 'Not addressed in reply',
  };
}

/**
 * Evaluates a client reply against open blockers (and checks conflicts on confirmed essentials)
 * per Section 7.6. Returns per-item evaluations and an updated, verified Brief.
 */
export function evaluateReply(
  brief: Brief,
  replyText: string,
  lexicon: Lexicon = defaultLexicon,
  at: string = brief.updatedAt ?? '',
): { evaluations: AnswerEvaluation[]; brief: Brief } {
  const replyIndex = brief.replyHistory.length;
  const replyId = `reply-${stableHash(`${brief.id}:${replyIndex}:${replyText}`)}`;
  const newHistory = [...brief.replyHistory, { id: replyId, at, text: replyText }];

  const rankedOpen = rankBlockers(brief.items);
  const openRankIndex = new Map(rankedOpen.map((item, idx) => [item.id, idx + 1]));

  const confirmedWithType = brief.items.filter(
    (item) => item.kind === 'confirmed' && item.answerType !== undefined,
  );
  const itemsToEvaluate = [...rankedOpen, ...confirmedWithType];

  const numberedSegments = splitNumberedSegments(replyText);
  const sentenceSegments = splitSentenceSegments(replyText);

  const evaluations: AnswerEvaluation[] = [];
  const evalById = new Map<string, AnswerEvaluation>();

  for (const item of itemsToEvaluate) {
    let evaluation: AnswerEvaluation;

    if (numberedSegments && openRankIndex.has(item.id)) {
      const rankNum = openRankIndex.get(item.id);
      const matchingSeg = numberedSegments.find((s) => s.number === rankNum);
      if (!matchingSeg) {
        evaluation = {
          itemId: item.id,
          status: 'open',
          reason: 'No numbered segment for this question',
        };
      } else {
        evaluation = evaluateSegmentForItem(
          item,
          replyText,
          [matchingSeg],
          brief.items,
          lexicon,
          true,
        );
      }
    } else {
      const candidateSegments =
        sentenceSegments.length > 0
          ? sentenceSegments
          : [{ start: 0, end: replyText.length, text: replyText }];
      evaluation = evaluateSegmentForItem(
        item,
        replyText,
        candidateSegments,
        brief.items,
        lexicon,
        false,
      );
    }

    evaluations.push(evaluation);
    evalById.set(item.id, evaluation);
  }

  const updatedItems = brief.items.map((item): Item => {
    const ev = evalById.get(item.id);
    if (!ev) return item;

    const answerEvent =
      ev.matchedText !== undefined && ev.matchedSpan !== undefined
        ? {
            type: 'answered' as const,
            at,
            replyId,
            quote: ev.matchedText,
            span: ev.matchedSpan,
            status: ev.status,
          }
        : null;

    if (item.kind === 'confirmed') {
      if (
        ev.status === 'conflicts' &&
        ev.matchedText !== undefined &&
        ev.matchedSpan !== undefined
      ) {
        return {
          ...item,
          status: 'conflicts',
          answer: {
            text: ev.matchedText,
            span: ev.matchedSpan,
            replyIndex,
          },
          ...(answerEvent ? { trail: [...(item.trail ?? []), answerEvent] } : {}),
        };
      }
      return item;
    }

    // If new reply didn't address this item, keep an earlier non-open status
    if (ev.status === 'open' && item.status !== 'open') {
      return item;
    }

    const nextStatus: Status = ev.status;
    if (ev.matchedText !== undefined && ev.matchedSpan !== undefined) {
      return {
        ...item,
        status: nextStatus,
        answer: {
          text: ev.matchedText,
          span: ev.matchedSpan,
          replyIndex,
        },
        ...(ev.chosenKey
          ? {
              chosen: {
                key: ev.chosenKey,
                replyId,
                span: ev.matchedSpan,
                quote: ev.matchedText,
              },
            }
          : {}),
        ...(answerEvent ? { trail: [...(item.trail ?? []), answerEvent] } : {}),
      };
    }

    return {
      ...item,
      status: nextStatus,
    };
  });

  const updatedBrief: Brief = {
    ...brief,
    replyHistory: newHistory,
    items: updatedItems,
    updatedAt: at,
  };

  return {
    evaluations,
    brief: verifyBrief(updatedBrief).brief,
  };
}

export const checkAnswers = evaluateReply;
