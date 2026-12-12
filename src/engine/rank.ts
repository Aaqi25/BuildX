import type { Item, Kind } from './types.ts';

const ESSENTIAL_ORDER: Record<string, number> = {
  Deadline: 0,
  Pages: 1,
  'Content owner': 2,
  'Definition of done': 3,
};

/**
 * Computes blocker priority per Section 7.5:
 * `base + severity`, where base is 100 for essentials, 60 for risk words, 0 for manual.
 */
export function computePriority(
  categoryOrItem:
    'essential' | 'risk' | 'manual' | { kind: Kind; severity?: number; manual?: boolean },
  severity = 0,
): number {
  if (typeof categoryOrItem === 'object') {
    if (categoryOrItem.manual || categoryOrItem.kind === 'confirmed') {
      return 0;
    }
    const sev = categoryOrItem.severity ?? 0;
    if (categoryOrItem.kind === 'missing') {
      return 100 + sev;
    }
    return 60 + sev;
  }
  if (categoryOrItem === 'essential') return 100 + severity;
  if (categoryOrItem === 'risk') return 60 + severity;
  return 0;
}

function getTierRank(item: Item): number {
  if (item.manual) return 2;
  if (item.label in ESSENTIAL_ORDER || item.kind === 'missing') return 0;
  return 1;
}

/**
 * Ranks open blockers (non-confirmed items whose status is not 'settled')
 * using Section 7.5 priority and tie-breakers:
 * 1. Priority descending (essentials 105 > risk words 61..65 > manual 0)
 * 2. Essentials order: Deadline, Pages, Content owner, Definition of done
 * 3. Order in the source text (`span[0]` ascending)
 */
export function rankBlockers(items: readonly Item[], limit?: number): Item[] {
  const indexed = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.kind !== 'confirmed' && item.status !== 'settled');

  indexed.sort((a, b) => {
    const prioDiff = b.item.priority - a.item.priority;
    if (prioDiff !== 0) return prioDiff;

    const tierDiff = getTierRank(a.item) - getTierRank(b.item);
    if (tierDiff !== 0) return tierDiff;

    if (getTierRank(a.item) === 0) {
      const essA = ESSENTIAL_ORDER[a.item.label] ?? Number.MAX_SAFE_INTEGER;
      const essB = ESSENTIAL_ORDER[b.item.label] ?? Number.MAX_SAFE_INTEGER;
      if (essA !== essB) return essA - essB;
    }

    const spanA = a.item.span?.[0] ?? Number.MAX_SAFE_INTEGER;
    const spanB = b.item.span?.[0] ?? Number.MAX_SAFE_INTEGER;
    if (spanA !== spanB) return spanA - spanB;

    return a.index - b.index;
  });

  const sorted = indexed.map(({ item }) => item);
  return limit !== undefined ? sorted.slice(0, limit) : sorted;
}
