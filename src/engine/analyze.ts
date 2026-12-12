import { computePriority } from './rank.ts';
import { loadLexicon } from './lexicon.ts';
import { scanRaw } from './scan.ts';
import { parseMessages, assignMessageRoles, clientRegions, messageIdForSpan } from './parse.ts';
import { stableHash } from './hash.ts';
import type {
  Brief,
  Deliverable,
  Item,
  Lexicon,
  Option,
  RiskWordEntry,
  Role,
  SourceFormat,
  TrailEvent,
} from './types.ts';
import { verifyBrief } from './verify.ts';

export { stableHash } from './hash.ts';

export const defaultLexicon: Lexicon = loadLexicon(['core-web']);
export const DEFAULT_LEXICON: Lexicon = defaultLexicon;

function makeItemId(prefix: string, label: string, span?: [number, number]): string {
  const spanKey = span ? `${span[0]}-${span[1]}` : 'none';
  return `${prefix}-${stableHash(`${prefix}:${label}:${spanKey}`)}`;
}

const OPTION_KEYS: Option['key'][] = ['A', 'B', 'C', 'D', 'E'];

export function buildChoiceOptions(
  entry: RiskWordEntry | undefined,
  readings: readonly string[] | undefined,
): Option[] {
  const source = entry?.options && entry.options.length > 0 ? entry.options : (readings ?? []);
  const options: Option[] = source
    .slice(0, 4)
    .map((text, index) => ({ key: OPTION_KEYS[index]!, text }));
  if (options.length > 0 && options.length < 5) {
    options.push({
      key: OPTION_KEYS[options.length]!,
      text: 'Something else (please describe)',
      other: true,
    });
  }
  return options;
}

const CONTENT_OWNER_OPTIONS: Option[] = [
  { key: 'A', text: 'I will provide the content' },
  { key: 'B', text: 'You create it' },
  { key: 'C', text: 'A mix' },
  { key: 'D', text: 'Something else (please describe)', other: true },
];

export interface AnalyzeOptions {
  briefId?: string;
  name?: string;
  now?: string;
  speakerRoles?: Record<string, Role>;
  enabledPackIds?: string[];
  customWords?: RiskWordEntry[];
  useChoiceQuestions?: boolean;
  messages?: ReturnType<typeof parseMessages>;
}

/**
 * Pure deterministic analysis pipeline. Time is supplied by the caller;
 * this function never reads a clock or randomness.
 */
export function analyze(
  raw: string,
  lexicon: Lexicon = defaultLexicon,
  options: AnalyzeOptions = {},
): Brief {
  const now = options.now ?? '';
  const parsed = options.messages ?? parseMessages(raw);
  const format: SourceFormat = parsed.format;
  const messages = assignMessageRoles(parsed.messages, options.speakerRoles, format);
  const regions: [number, number][] =
    format === 'plain' ? (raw.length > 0 ? [[0, raw.length]] : []) : clientRegions(messages);

  const scan = scanRaw(raw, lexicon, regions);
  const useChoices = options.useChoiceQuestions !== false;

  const confirmedItems: Item[] = [];
  const unclearItems: Item[] = [];
  const missingItems: Item[] = [];
  const deliverables: Deliverable[] = [];
  const seenDeliverableTexts = new Set<string>();

  const quotedTrail = (span: [number, number], quote: string): TrailEvent[] => [
    {
      type: 'quoted',
      at: now,
      source: 'request',
      ...(messageIdForSpan(messages, span) ? { messageId: messageIdForSpan(messages, span) } : {}),
      quote,
      span,
    },
  ];

  // 1. Deliverable nouns -> confirmed items + deliverables
  for (const match of scan.deliverableMatches) {
    const itemId = makeItemId('conf', match.label, match.span);
    const messageId = messageIdForSpan(messages, match.span);
    const confirmedItem: Item = {
      id: itemId,
      kind: 'confirmed',
      label: match.label,
      quote: match.quote,
      span: match.span,
      status: 'settled',
      priority: 0,
      ...(messageId ? { messageId } : {}),
      trail: quotedTrail(match.span, match.quote),
    };
    if (match.matchCount > 1) {
      confirmedItem.matchCount = match.matchCount;
      confirmedItem.allSpans = match.allSpans;
    }
    confirmedItems.push(confirmedItem);

    const delivKey = match.label.toLowerCase();
    if (!seenDeliverableTexts.has(delivKey)) {
      seenDeliverableTexts.add(delivKey);
      deliverables.push({
        id: makeItemId('deliv', match.label, match.span),
        text: match.label,
        tbc: false,
        sourceItemId: itemId,
      });
    }
  }

  // 2. Explicit count facts not already covered by Pages essential
  for (const fact of scan.explicitCounts) {
    if (fact.unit === 'languages' || fact.unit === 'revisions') {
      const label = fact.unit === 'languages' ? 'Languages' : 'Revisions';
      const messageId = messageIdForSpan(messages, fact.span);
      confirmedItems.push({
        id: makeItemId('fact', label, fact.span),
        kind: 'confirmed',
        label,
        quote: fact.quote,
        span: fact.span,
        answerType: 'count',
        status: 'settled',
        priority: 0,
        ...(messageId ? { messageId } : {}),
        trail: quotedTrail(fact.span, fact.quote),
      });
    }
  }

  // 3. Risk words -> unclear items (ordered by first appearance in text)
  for (const match of scan.riskMatches) {
    const { entry } = match;
    const messageId = messageIdForSpan(messages, match.span);
    const item: Item = {
      id: makeItemId('unclear', entry.label, match.span),
      kind: 'unclear',
      label: entry.label,
      quote: match.quote,
      span: match.span,
      reason: entry.reason,
      readings: [...entry.readings],
      question: entry.question,
      answerType: entry.answerType,
      status: 'open',
      priority: computePriority('risk', entry.severity),
      ...(messageId ? { messageId } : {}),
      ...(useChoices ? { options: buildChoiceOptions(entry, entry.readings) } : {}),
      trail: quotedTrail(match.span, match.quote),
    };
    if (match.matchCount > 1) {
      item.matchCount = match.matchCount;
      item.allSpans = match.allSpans;
    }
    unclearItems.push(item);
  }

  // 4. Essentials (always evaluated in lexicon order: Deadline, Pages, Content owner, Definition of done)
  const essentialById = new Map(scan.essentialConfirmations.map((c) => [c.entry.id, c]));
  const confirmedEssentialLabels = new Set<string>();

  for (const essential of lexicon.essentials) {
    const matched = essentialById.get(essential.id);
    if (matched) {
      confirmedEssentialLabels.add(essential.label);
      const messageId = messageIdForSpan(messages, matched.span);
      confirmedItems.push({
        id: makeItemId('ess-conf', essential.label, matched.span),
        kind: 'confirmed',
        label: essential.label,
        quote: matched.quote,
        span: matched.span,
        answerType: essential.answerType,
        status: 'settled',
        priority: 0,
        ...(messageId ? { messageId } : {}),
        trail: quotedTrail(matched.span, matched.quote),
      });
    } else {
      missingItems.push({
        id: makeItemId('missing', essential.label),
        kind: 'missing',
        label: essential.label,
        question: essential.question,
        answerType: essential.answerType,
        status: 'open',
        priority: computePriority('essential', essential.severity),
        ...(useChoices && essential.label === 'Content owner'
          ? { options: CONTENT_OWNER_OPTIONS.map((option) => ({ ...option })) }
          : {}),
      });
    }
  }

  // 5. Implied TBC deliverables only for found deliverable nouns
  for (const match of scan.deliverableMatches) {
    const sourceItemId = makeItemId('conf', match.label, match.span);
    for (const tbcLabel of match.entry.impliedTbc) {
      if (tbcLabel.toLowerCase().startsWith('pages:') && confirmedEssentialLabels.has('Pages')) {
        continue;
      }
      const key = tbcLabel.toLowerCase();
      if (!seenDeliverableTexts.has(key)) {
        seenDeliverableTexts.add(key);
        deliverables.push({
          id: makeItemId('tbc', tbcLabel, match.span),
          text: tbcLabel,
          tbc: true,
          sourceItemId,
        });
      }
    }
  }

  confirmedItems.sort((a, b) => (a.span?.[0] ?? 0) - (b.span?.[0] ?? 0));
  unclearItems.sort((a, b) => (a.span?.[0] ?? 0) - (b.span?.[0] ?? 0));

  const brief: Brief = {
    id: options.briefId ?? `brief-${stableHash(raw)}`,
    ...(options.name ? { name: options.name } : {}),
    raw,
    replyHistory: [],
    items: [...confirmedItems, ...unclearItems, ...missingItems],
    deliverables,
    snapshots: [],
    createdAt: now,
    updatedAt: now,
    format,
    messages,
    speakerRoles: options.speakerRoles ? { ...options.speakerRoles } : {},
    laterRequests: [],
    enabledPackIds: options.enabledPackIds ? [...options.enabledPackIds] : ['core-web'],
    customWords: options.customWords ? [...options.customWords] : [],
    useChoiceQuestions: useChoices,
  };

  return verifyBrief(brief).brief;
}

/**
 * Re-runs analysis after a lexicon/role change while preserving human edits,
 * answered status, chosen options and trail history wherever the item id survives.
 */
export function mergeReanalysis(previous: Brief, next: Brief): Brief {
  const oldById = new Map(previous.items.map((item) => [item.id, item]));
  const nextIds = new Set(next.items.map((item) => item.id));
  const mergedItems: Item[] = next.items.map((item) => {
    const old = oldById.get(item.id);
    if (!old) return item;
    return {
      ...item,
      question: old.question ?? item.question,
      reason: old.reason ?? item.reason,
      label: old.label ?? item.label,
      status: old.status,
      ...(old.answer ? { answer: old.answer } : {}),
      ...(old.chosen ? { chosen: old.chosen } : {}),
      ...(old.askedNumber !== undefined ? { askedNumber: old.askedNumber } : {}),
      ...(old.askedAt !== undefined ? { askedAt: old.askedAt } : {}),
      ...(old.options ? { options: old.options } : {}),
      ...(old.manual ? { manual: true } : {}),
      ...(old.trail ? { trail: old.trail } : {}),
    };
  });

  for (const old of previous.items) {
    if (nextIds.has(old.id)) continue;
    const worthKeeping =
      old.manual ||
      Boolean(old.answer) ||
      Boolean(old.chosen) ||
      old.status !== (old.kind === 'confirmed' ? 'settled' : 'open') ||
      (old.trail?.length ?? 0) > 1;
    if (worthKeeping) {
      mergedItems.push({ ...old, stale: true });
    }
  }

  return {
    ...next,
    id: previous.id,
    name: previous.name ?? next.name,
    createdAt: previous.createdAt,
    updatedAt: previous.updatedAt,
    replyHistory: previous.replyHistory,
    snapshots: previous.snapshots,
    laterRequests: previous.laterRequests ?? [],
    speakerRoles: next.speakerRoles ?? previous.speakerRoles,
    enabledPackIds: next.enabledPackIds,
    customWords: next.customWords,
    useChoiceQuestions: next.useChoiceQuestions,
    raw: previous.raw,
    format: next.format,
    messages: next.messages,
    items: mergedItems,
  };
}
