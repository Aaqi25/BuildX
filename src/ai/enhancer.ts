import type { Brief, Item, Kind } from '../engine/types';
import { isRecord, isValidSpan } from '../storage/migrate';
import { AI_REJECTED_NOTICE, AI_SYSTEM_PROMPT, buildEnhancerUserPrompt } from './prompt';
import type { AiProviderAdapter } from './providers';

export interface Enhancer {
  enhance(raw: string, base: Brief): Promise<Brief>;
}

export type VerifyBriefFn = (b: Brief) => { brief: Brief; dropped: string[] };

export interface EnhanceResult {
  brief: Brief;
  usedAi: boolean;
  notice: string | null;
  dropped: string[];
}

export interface CreateEnhancerOptions {
  provider: AiProviderAdapter;
  verifyFn: VerifyBriefFn;
  onNotice?: (notice: string) => void;
}

interface ValidatedAiItem {
  id?: string;
  kind: Kind;
  label: string;
  quote?: string;
  span?: [number, number];
  reason?: string;
  readings?: string[];
  question: string;
}

const DISALLOWED_I3_PATTERNS: readonly RegExp[] = [
  /[$€£¥₹]\s*\d+(?:[.,]\d+)?/i,
  /\b\d+(?:[.,]\d+)?\s*(?:usd|eur|gbp|inr|dollars?|euros?|pounds?|bucks?)\b/i,
  /\b\d+(?:[.,]\d+)?\s*(?:hours?|hrs?|days?|weeks?|months?|years?|minutes?|mins?)\b/i,
  /\b\d+(?:[.,]\d+)?\s*%/,
];

function hasDisallowedNumber(text: string, raw: string): boolean {
  for (const pattern of DISALLOWED_I3_PATTERNS) {
    const match = pattern.exec(text);
    if (match && !raw.toLowerCase().includes(match[0].toLowerCase())) {
      return true;
    }
  }
  return false;
}

function validateNoInventedNumbers(item: ValidatedAiItem, raw: string): boolean {
  const fieldsToCheck: string[] = [item.label, item.question];
  if (item.reason) {
    fieldsToCheck.push(item.reason);
  }
  if (item.readings) {
    fieldsToCheck.push(...item.readings);
  }
  return fieldsToCheck.every((field) => !hasDisallowedNumber(field, raw));
}

function stripJsonCodeFence(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith('```') && trimmed.endsWith('```')) {
    const firstNewline = trimmed.indexOf('\n');
    if (firstNewline !== -1) {
      return trimmed.slice(firstNewline + 1, -3).trim();
    }
  }
  return trimmed;
}

function findMatchingBaseMissingItem(item: ValidatedAiItem, base: Brief): Item | undefined {
  return base.items.find(
    (existing) =>
      existing.kind === 'missing' &&
      ((item.id !== undefined && existing.id === item.id) ||
        existing.label.toLowerCase() === item.label.toLowerCase()),
  );
}

function validateAndParseAiResponse(
  responseText: string,
  raw: string,
  base: Brief,
): ValidatedAiItem[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonCodeFence(responseText));
  } catch {
    return null;
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.items)) {
    return null;
  }

  const validated: ValidatedAiItem[] = [];

  for (const entry of parsed.items) {
    if (!isRecord(entry)) {
      return null;
    }

    if (entry.kind !== 'unclear' && entry.kind !== 'confirmed' && entry.kind !== 'missing') {
      return null;
    }
    const kind: Kind = entry.kind;

    if (typeof entry.label !== 'string' || entry.label.trim().length === 0) {
      return null;
    }
    const label = entry.label.trim();

    if (typeof entry.question !== 'string' || entry.question.trim().length === 0) {
      return null;
    }
    const question = entry.question.trim();

    if (entry.id !== undefined && typeof entry.id !== 'string') {
      return null;
    }

    let reason: string | undefined;
    if (entry.reason !== undefined) {
      if (typeof entry.reason !== 'string' || entry.reason.trim().length === 0) {
        return null;
      }
      reason = entry.reason.trim();
    }

    let readings: string[] | undefined;
    if (entry.readings !== undefined) {
      if (
        !Array.isArray(entry.readings) ||
        entry.readings.length === 0 ||
        entry.readings.length > 3 ||
        !entry.readings.every((r) => typeof r === 'string' && r.trim().length > 0)
      ) {
        return null;
      }
      readings = entry.readings.map((r) => r.trim());
    }

    const candidateBase: ValidatedAiItem = {
      ...(entry.id !== undefined ? { id: entry.id } : {}),
      kind,
      label,
      ...(reason !== undefined ? { reason } : {}),
      ...(readings !== undefined ? { readings } : {}),
      question,
    };

    if (kind === 'missing') {
      // Missing items cannot be invented; they may only refine an existing missing essential in base.
      const matchingMissing = findMatchingBaseMissingItem(candidateBase, base);
      if (!matchingMissing) {
        return null;
      }
      if (!validateNoInventedNumbers(candidateBase, raw)) {
        return null;
      }
      validated.push(candidateBase);
      continue;
    }

    // Both 'confirmed' and 'unclear' items from AI require a verbatim quote verified against raw.
    if (typeof entry.quote !== 'string' || entry.quote.length === 0) {
      return null;
    }
    const quote = entry.quote;

    let span: [number, number];
    if (entry.span !== undefined) {
      if (!isValidSpan(entry.span)) {
        return null;
      }
      const [start, end] = entry.span;
      if (end > raw.length || raw.slice(start, end) !== quote) {
        return null;
      }
      span = [start, end];
    } else {
      const idx = raw.indexOf(quote);
      if (idx === -1) {
        return null;
      }
      span = [idx, idx + quote.length];
    }

    const validatedWithQuote: ValidatedAiItem = {
      ...candidateBase,
      quote,
      span,
    };

    if (!validateNoInventedNumbers(validatedWithQuote, raw)) {
      return null;
    }

    validated.push(validatedWithQuote);
  }

  return validated;
}

function stableAiItemId(label: string, span: [number, number]): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `ai-${slug || 'item'}-${span[0]}-${span[1]}`;
}

function mergeAiItems(base: Brief, aiItems: ValidatedAiItem[]): Brief {
  const nextItems: Item[] = base.items.map((item) => ({ ...item }));

  for (const aiItem of aiItems) {
    if (aiItem.kind === 'missing') {
      const idx = nextItems.findIndex(
        (existing) =>
          existing.kind === 'missing' &&
          ((aiItem.id !== undefined && existing.id === aiItem.id) ||
            existing.label.toLowerCase() === aiItem.label.toLowerCase()),
      );
      if (idx !== -1) {
        const current = nextItems[idx];
        if (current) {
          nextItems[idx] = {
            ...current,
            question: aiItem.question,
            ...(aiItem.reason !== undefined ? { reason: aiItem.reason } : {}),
            ...(aiItem.readings !== undefined ? { readings: aiItem.readings } : {}),
          };
        }
      }
      continue;
    }

    if (!aiItem.quote || !aiItem.span) {
      continue;
    }

    const existingIdx = nextItems.findIndex(
      (existing) =>
        (aiItem.id !== undefined && existing.id === aiItem.id) ||
        (existing.kind === aiItem.kind &&
          existing.span !== undefined &&
          existing.span[0] === aiItem.span?.[0] &&
          existing.span[1] === aiItem.span?.[1]),
    );

    if (existingIdx !== -1) {
      const current = nextItems[existingIdx];
      if (current) {
        nextItems[existingIdx] = {
          ...current,
          question: aiItem.question,
          ...(aiItem.reason !== undefined ? { reason: aiItem.reason } : {}),
          ...(aiItem.readings !== undefined ? { readings: aiItem.readings } : {}),
        };
      }
      continue;
    }

    const newItem: Item = {
      id: stableAiItemId(aiItem.label, aiItem.span),
      kind: aiItem.kind,
      label: aiItem.label,
      quote: aiItem.quote,
      span: aiItem.span,
      ...(aiItem.reason !== undefined ? { reason: aiItem.reason } : {}),
      ...(aiItem.readings !== undefined ? { readings: aiItem.readings } : {}),
      question: aiItem.question,
      status: aiItem.kind === 'confirmed' ? 'settled' : 'open',
      priority: aiItem.kind === 'unclear' ? 63 : 0,
    };
    nextItems.push(newItem);
  }

  return {
    ...base,
    items: nextItems,
  };
}

function passesDirectI1(brief: Brief): boolean {
  return brief.items.every((item) => {
    if (item.quote === undefined && item.span === undefined) {
      return true;
    }
    if (item.quote === undefined || item.span === undefined) {
      return false;
    }
    const [start, end] = item.span;
    return start >= 0 && end <= brief.raw.length && brief.raw.slice(start, end) === item.quote;
  });
}

/**
 * Runs optional AI enhancement with strict schema validation, I1/I2/I3 checks,
 * verification via verifyFn, and graceful fallback to `base` on any failure.
 */
export async function enhanceWithFallback(
  raw: string,
  base: Brief,
  provider: AiProviderAdapter,
  verifyFn: VerifyBriefFn,
): Promise<EnhanceResult> {
  if (raw.trim().length === 0) {
    return {
      brief: base,
      usedAi: false,
      notice: null,
      dropped: [],
    };
  }

  let responseText: string;
  try {
    responseText = await provider.complete({
      systemPrompt: AI_SYSTEM_PROMPT,
      userPrompt: buildEnhancerUserPrompt(raw, base),
    });
  } catch {
    return {
      brief: base,
      usedAi: false,
      notice: AI_REJECTED_NOTICE,
      dropped: [],
    };
  }

  const aiItems = validateAndParseAiResponse(responseText, raw, base);
  if (!aiItems) {
    return {
      brief: base,
      usedAi: false,
      notice: AI_REJECTED_NOTICE,
      dropped: [],
    };
  }

  const candidateBrief = mergeAiItems({ ...base, raw }, aiItems);
  const verified = verifyFn(candidateBrief);

  if (verified.dropped.length > 0 || !passesDirectI1(verified.brief)) {
    return {
      brief: base,
      usedAi: false,
      notice: AI_REJECTED_NOTICE,
      dropped: verified.dropped,
    };
  }

  return {
    brief: verified.brief,
    usedAi: true,
    notice: null,
    dropped: [],
  };
}

export function createEnhancer(
  options: CreateEnhancerOptions,
): Enhancer & { enhanceWithResult(raw: string, base: Brief): Promise<EnhanceResult> } {
  async function enhanceWithResult(raw: string, base: Brief): Promise<EnhanceResult> {
    const result = await enhanceWithFallback(raw, base, options.provider, options.verifyFn);
    if (result.notice && options.onNotice) {
      options.onNotice(result.notice);
    }
    return result;
  }

  return {
    enhanceWithResult,
    async enhance(raw: string, base: Brief): Promise<Brief> {
      const result = await enhanceWithResult(raw, base);
      return result.brief;
    },
  };
}
