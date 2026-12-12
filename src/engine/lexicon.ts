import coreWebJson from './packs/core-web.json' with { type: 'json' };
import brandingJson from './packs/branding-design.json' with { type: 'json' };
import videoJson from './packs/video.json' with { type: 'json' };
import copywritingJson from './packs/copywriting.json' with { type: 'json' };
import mobileAppJson from './packs/mobile-app.json' with { type: 'json' };
import socialMediaJson from './packs/social-media.json' with { type: 'json' };
import hinglishJson from './packs/hinglish.json' with { type: 'json' };
import tamilJson from './packs/tamil-translit.json' with { type: 'json' };
import legacyLexiconJson from './lexicon.json' with { type: 'json' };
import type {
  CreepPhrase,
  DeliverableNounEntry,
  EssentialEntry,
  Lexicon,
  LexiconPack,
  RiskWordEntry,
} from './types.ts';

export const PACK_LIMITS = {
  maxEntriesPerPack: 500,
  maxPhrasesPerWord: 5,
  maxEnabledPacks: 10,
  minPhraseLength: 1,
  maxPhraseLength: 60,
  minReadings: 2,
  maxReadings: 3,
  maxOptionLength: 80,
  maxReasonLength: 200,
  maxQuestionLength: 200,
} as const;

export const FORBIDDEN_CONTENT_REGEX =
  /\b(?:price|pricing|cost|costs|fee|fees|charge|charges|billable|bill|invoice|quotation|quote you|rate|rates|budget|hour|hours|day|days|week|weeks|deadline|estimate|estimates)\b|[$₹€£%]|\d/i;

const SHIPPED_PACKS: LexiconPack[] = [
  coreWebJson,
  brandingJson,
  videoJson,
  copywritingJson,
  mobileAppJson,
  socialMediaJson,
  hinglishJson,
  tamilJson,
] as unknown as LexiconPack[];

const ESSENTIALS = (legacyLexiconJson as { essentials: EssentialEntry[] }).essentials;

export const PACK_CATALOGUE: LexiconPack[] = SHIPPED_PACKS;

export function getPack(packId: string): LexiconPack | undefined {
  return SHIPPED_PACKS.find((pack) => pack.id === packId);
}

function normalizeEntry(entry: RiskWordEntry): RiskWordEntry {
  const phrases = entry.phrases ?? entry.patterns ?? [];
  return {
    ...entry,
    phrases: [...phrases],
    patterns: [...phrases],
    readings: [...(entry.readings ?? [])],
    ...(entry.options ? { options: [...entry.options] } : {}),
  };
}

function normalizeNoun(entry: DeliverableNounEntry): DeliverableNounEntry {
  const phrases = entry.phrases ?? entry.patterns ?? [];
  return {
    ...entry,
    phrases: [...phrases],
    patterns: [...phrases],
    impliedTbc: [...(entry.impliedTbc ?? [])],
  };
}

export interface MergeCandidate<T> {
  value: T;
  priority: number;
  phrases: string[];
}

function mergeByPhrase<T extends { id: string }>(candidates: MergeCandidate<T>[]): T[] {
  const claimed = new Set<string>();
  const result: T[] = [];
  const sorted = [...candidates].sort((a, b) => b.priority - a.priority);
  for (const candidate of sorted) {
    const kept = candidate.phrases.filter((phrase) => {
      const key = phrase.trim().toLowerCase();
      if (!key || claimed.has(key)) {
        return false;
      }
      claimed.add(key);
      return true;
    });
    if (kept.length === 0) {
      continue;
    }
    result.push({
      ...candidate.value,
      ...(kept.length > 0 ? { phrases: kept, patterns: kept } : {}),
    } as T);
  }
  return result;
}

/**
 * Loads and merges the requested lexicon packs plus optional custom words.
 * Deterministic: the same pack ids and custom words always merge the same way.
 * Custom entries beat non-core packs, which beat core-web for identical phrases.
 */
export function loadLexicon(
  enabledPackIds: readonly string[] = ['core-web'],
  customWords: readonly RiskWordEntry[] = [],
): Lexicon {
  const ids = enabledPackIds.slice(0, PACK_LIMITS.maxEnabledPacks);
  const selected = (ids.length > 0 ? ids : ['core-web'])
    .map((id) => getPack(id))
    .filter((pack): pack is LexiconPack => Boolean(pack));

  const riskCandidates: MergeCandidate<RiskWordEntry>[] = [];
  const nounCandidates: MergeCandidate<DeliverableNounEntry>[] = [];
  const creepByPhrase = new Map<string, { phrase: CreepPhrase; priority: number }>();
  const deflections: string[] = [];

  for (const pack of selected) {
    const priority = pack.id === 'core-web' ? 1 : 2;
    for (const word of pack.riskWords) {
      const normalized = normalizeEntry(word);
      riskCandidates.push({ value: normalized, priority, phrases: normalized.phrases });
    }
    for (const noun of pack.deliverableNouns) {
      const normalized = normalizeNoun(noun);
      nounCandidates.push({ value: normalized, priority, phrases: normalized.phrases });
    }
    for (const creep of pack.creepPhrases ?? []) {
      const key = creep.phrase.trim().toLowerCase();
      const existing = creepByPhrase.get(key);
      if (!existing || priority > existing.priority) {
        creepByPhrase.set(key, { phrase: creep, priority });
      }
    }
    for (const pattern of pack.deflectionPatterns ?? []) {
      if (!deflections.includes(pattern)) {
        deflections.push(pattern);
      }
    }
  }

  for (const custom of customWords) {
    const normalized = normalizeEntry(custom);
    riskCandidates.push({ value: normalized, priority: 3, phrases: normalized.phrases });
  }

  const riskWords = mergeByPhrase(riskCandidates);
  const deliverableNouns = mergeByPhrase(nounCandidates);
  const creepPhrases = Array.from(creepByPhrase.values())
    .map((entry) => entry.phrase)
    .sort((a, b) => a.id.localeCompare(b.id));

  return {
    packs: selected,
    essentials: ESSENTIALS,
    riskWords,
    deliverableNouns,
    creepPhrases,
    deflectionPatterns: deflections,
  };
}

export interface PackValidationResult {
  ok: boolean;
  errors: string[];
  pack?: LexiconPack;
}

function checkText(
  value: unknown,
  field: string,
  maxLength: number,
  errors: string[],
  checkForbidden = false,
): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push(`${field} must be a non-empty string`);
    return null;
  }
  if (value.length > maxLength) {
    errors.push(`${field} exceeds ${maxLength} characters`);
    return null;
  }
  if (checkForbidden && FORBIDDEN_CONTENT_REGEX.test(value)) {
    errors.push(`${field} contains a money, time-estimate or percentage word`);
    return null;
  }
  return value;
}

/**
 * Hand-written validator for imported/custom lexicon data (I12).
 * No eval, no dynamic code, and phrases are always treated as literal strings.
 */
export function validateLexiconPack(input: unknown): PackValidationResult {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['Pack must be an object'] };
  }
  const record = input as Record<string, unknown>;
  const id = checkText(record.id, 'id', 80, errors);
  const name = checkText(record.name, 'name', 120, errors);
  const language = checkText(record.language, 'language', 30, errors);
  if (typeof record.version !== 'number' || !Number.isInteger(record.version)) {
    errors.push('version must be an integer');
  }
  if (typeof record.reviewed !== 'boolean') {
    errors.push('reviewed must be a boolean');
  }
  if (!Array.isArray(record.riskWords)) {
    errors.push('riskWords must be an array');
  } else if (record.riskWords.length > PACK_LIMITS.maxEntriesPerPack) {
    errors.push(`riskWords exceeds ${PACK_LIMITS.maxEntriesPerPack} entries`);
  }

  const riskWords: RiskWordEntry[] = [];
  if (Array.isArray(record.riskWords)) {
    record.riskWords.forEach((rawWord, index) => {
      if (typeof rawWord !== 'object' || rawWord === null) {
        errors.push(`riskWords[${index}] must be an object`);
        return;
      }
      const word = rawWord as Record<string, unknown>;
      const wordId = checkText(word.id, `riskWords[${index}].id`, 80, errors);
      const label = checkText(word.label, `riskWords[${index}].label`, 120, errors);
      const phrasesRaw = Array.isArray(word.phrases)
        ? word.phrases
        : Array.isArray(word.patterns)
          ? word.patterns
          : null;
      if (!phrasesRaw || phrasesRaw.length === 0) {
        errors.push(`riskWords[${index}].phrases must be a non-empty array`);
        return;
      }
      if (phrasesRaw.length > PACK_LIMITS.maxPhrasesPerWord) {
        errors.push(`riskWords[${index}].phrases exceeds ${PACK_LIMITS.maxPhrasesPerWord}`);
      }
      const phrases: string[] = [];
      phrasesRaw.forEach((phrase, phraseIndex) => {
        if (typeof phrase !== 'string') {
          errors.push(`riskWords[${index}].phrases[${phraseIndex}] must be a string`);
          return;
        }
        if (
          phrase.length < PACK_LIMITS.minPhraseLength ||
          phrase.length > PACK_LIMITS.maxPhraseLength
        ) {
          errors.push(
            `riskWords[${index}].phrases[${phraseIndex}] must be ${PACK_LIMITS.minPhraseLength}-${PACK_LIMITS.maxPhraseLength} characters`,
          );
          return;
        }
        phrases.push(phrase);
      });
      const severity = word.severity;
      if (typeof severity !== 'number' || severity < 1 || severity > 5) {
        errors.push(`riskWords[${index}].severity must be 1-5`);
      }
      const reason = checkText(
        word.reason,
        `riskWords[${index}].reason`,
        PACK_LIMITS.maxReasonLength,
        errors,
      );
      const question = checkText(
        word.question,
        `riskWords[${index}].question`,
        PACK_LIMITS.maxQuestionLength,
        errors,
      );
      const readingsRaw = Array.isArray(word.readings) ? word.readings : [];
      if (
        readingsRaw.length < PACK_LIMITS.minReadings ||
        readingsRaw.length > PACK_LIMITS.maxReadings
      ) {
        errors.push(`riskWords[${index}].readings must contain 2-3 entries`);
      }
      const readings: string[] = [];
      readingsRaw.forEach((reading, readingIndex) => {
        const checked = checkText(
          reading,
          `riskWords[${index}].readings[${readingIndex}]`,
          120,
          errors,
          true,
        );
        if (checked) readings.push(checked);
      });
      const optionsRaw = Array.isArray(word.options) ? word.options : [];
      if (optionsRaw.length > 4) {
        errors.push(`riskWords[${index}].options must contain at most 4 entries`);
      }
      const options: string[] = [];
      optionsRaw.forEach((option, optionIndex) => {
        const checked = checkText(
          option,
          `riskWords[${index}].options[${optionIndex}]`,
          PACK_LIMITS.maxOptionLength,
          errors,
          true,
        );
        if (checked) options.push(checked);
      });
      if (wordId && label && reason && question && phrases.length > 0) {
        riskWords.push({
          id: wordId,
          label,
          phrases,
          patterns: phrases,
          severity: (severity as number) ?? 3,
          reason,
          readings,
          question,
          ...(options.length > 0 ? { options } : {}),
          ...(typeof word.answerType === 'string'
            ? { answerType: word.answerType as RiskWordEntry['answerType'] }
            : {}),
        });
      }
    });
  }

  if (errors.length > 0 || !id || !name || !language) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: [],
    pack: {
      id,
      name,
      language,
      version: Number(record.version),
      reviewed: Boolean(record.reviewed),
      riskWords,
      deliverableNouns: [],
      creepPhrases: [],
      deflectionPatterns: [],
    },
  };
}

export const defaultPacks = SHIPPED_PACKS.map((pack) => pack.id);

/**
 * Validates a single user-supplied custom word (I12): phrases are literal,
 * readings/options are checked for money/time/percentage claims.
 */
export function validateCustomWord(input: unknown): PackValidationResult {
  return validateLexiconPack({
    id: 'custom-pack',
    name: 'Custom words',
    language: 'en',
    version: 1,
    reviewed: true,
    riskWords: [input],
    deliverableNouns: [],
    creepPhrases: [],
    deflectionPatterns: [],
  });
}
