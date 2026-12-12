import lexiconJson from './lexicon.json' with { type: 'json' };
import { computePriority } from './rank.ts';
import { scanRaw } from './scan.ts';
import type { Brief, Deliverable, Item, Lexicon } from './types.ts';
import { verifyBrief } from './verify.ts';

export const defaultLexicon: Lexicon = lexiconJson as Lexicon;
export const DEFAULT_LEXICON: Lexicon = defaultLexicon;

/**
 * Deterministic 32-bit FNV-1a hash used for stable item and brief IDs.
 */
export function stableHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function makeItemId(prefix: string, label: string, span?: [number, number]): string {
  const spanKey = span ? `${span[0]}-${span[1]}` : 'none';
  return `${prefix}-${stableHash(`${prefix}:${label}:${spanKey}`)}`;
}

export interface AnalyzeOptions {
  briefId?: string;
  name?: string;
  now?: string;
}

/**
 * Pure deterministic analysis pipeline (Section 7.2):
 * Scans raw client text against the lexicon, builds verified confirmed/unclear/missing items
 * and deliverables checklist, computes priorities, and enforces quote integrity via verifyBrief.
 */
export function analyze(
  raw: string,
  lexicon: Lexicon = defaultLexicon,
  options: AnalyzeOptions = {},
): Brief {
  const now = options.now ?? new Date().toISOString();
  const scan = scanRaw(raw, lexicon);

  const confirmedItems: Item[] = [];
  const unclearItems: Item[] = [];
  const missingItems: Item[] = [];
  const deliverables: Deliverable[] = [];
  const seenDeliverableTexts = new Set<string>();

  // 1. Deliverable nouns -> confirmed items + deliverables
  for (const match of scan.deliverableMatches) {
    const itemId = makeItemId('conf', match.label, match.span);
    const confirmedItem: Item = {
      id: itemId,
      kind: 'confirmed',
      label: match.label,
      quote: match.quote,
      span: match.span,
      status: 'settled',
      priority: 0,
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
      confirmedItems.push({
        id: makeItemId('fact', label, fact.span),
        kind: 'confirmed',
        label,
        quote: fact.quote,
        span: fact.span,
        answerType: 'count',
        status: 'settled',
        priority: 0,
      });
    }
  }

  // 3. Risk words -> unclear items (ordered by first appearance in text)
  for (const match of scan.riskMatches) {
    const { entry } = match;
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
      confirmedItems.push({
        id: makeItemId('ess-conf', essential.label, matched.span),
        kind: 'confirmed',
        label: essential.label,
        quote: matched.quote,
        span: matched.span,
        answerType: essential.answerType,
        status: 'settled',
        priority: 0,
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
  };

  return verifyBrief(brief).brief;
}
