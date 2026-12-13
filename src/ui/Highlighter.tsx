import { memo, useEffect, useMemo, useRef } from 'react';
import type { Item, Kind } from '../engine/types';

export interface HighlighterProps {
  raw: string;
  items: Item[];
  activeItemId: string | null;
  focusRequestTick: number;
  onSelectItem: (itemId: string) => void;
}

interface HighlightSegment {
  key: string;
  start: number;
  end: number;
  text: string;
  itemIds: string[];
  primaryItemId: string;
  kind: Kind;
  labels: string[];
}

type RenderChunk =
  { type: 'text'; key: string; text: string } | { type: 'highlight'; segment: HighlightSegment };

function buildSegments(raw: string, items: Item[]): RenderChunk[] {
  interface RawEntry {
    start: number;
    end: number;
    itemId: string;
    kind: Kind;
    label: string;
  }

  const entries: RawEntry[] = [];
  for (const item of items) {
    const spans =
      item.allSpans && item.allSpans.length > 0 ? item.allSpans : item.span ? [item.span] : [];
    for (const [start, end] of spans) {
      if (start >= 0 && end > start && end <= raw.length) {
        entries.push({
          start,
          end,
          itemId: item.id,
          kind: item.kind,
          label: item.label,
        });
      }
    }
  }

  entries.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - b.start - (a.end - a.start);
  });

  const merged: HighlightSegment[] = [];
  for (const entry of entries) {
    const last = merged[merged.length - 1];
    if (last && last.start === entry.start && last.end === entry.end) {
      if (!last.itemIds.includes(entry.itemId)) {
        last.itemIds.push(entry.itemId);
        last.labels.push(entry.label);
      }
      if (entry.kind === 'unclear') {
        last.kind = 'unclear';
      }
      continue;
    }

    if (last && entry.start < last.end) {
      // Skip overlapping shorter span so raw text is rendered once without distortion.
      continue;
    }

    merged.push({
      key: `hl-${entry.start}-${entry.end}`,
      start: entry.start,
      end: entry.end,
      text: raw.slice(entry.start, entry.end),
      itemIds: [entry.itemId],
      primaryItemId: entry.itemId,
      kind: entry.kind,
      labels: [entry.label],
    });
  }

  const chunks: RenderChunk[] = [];
  let cursor = 0;
  for (const segment of merged) {
    if (segment.start > cursor) {
      chunks.push({
        type: 'text',
        key: `txt-${cursor}-${segment.start}`,
        text: raw.slice(cursor, segment.start),
      });
    }
    chunks.push({ type: 'highlight', segment });
    cursor = segment.end;
  }
  if (cursor < raw.length) {
    chunks.push({
      type: 'text',
      key: `txt-${cursor}-${raw.length}`,
      text: raw.slice(cursor),
    });
  }

  return chunks;
}

export const Highlighter = memo(function Highlighter({
  raw,
  items,
  activeItemId,
  focusRequestTick,
  onSelectItem,
}: HighlighterProps) {
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    if (!activeItemId || focusRequestTick === 0) {
      return;
    }
    const target = buttonRefs.current.get(activeItemId);
    if (target) {
      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [activeItemId, focusRequestTick]);

  const chunks = useMemo(() => buildSegments(raw, items), [raw, items]);

  return (
    <section className="panel" aria-labelledby="proven-text-heading">
      <div className="panel-header">
        <h3 id="proven-text-heading" className="panel-title">
          Verified source message
        </h3>
        <span className="field-label-sm">Click any highlight to jump to its brief item</span>
      </div>
      <div className="highlighter-surface" data-testid="highlighter-surface">
        {chunks.map((chunk) => {
          if (chunk.type === 'text') {
            return <span key={chunk.key}>{chunk.text}</span>;
          }
          const { segment } = chunk;
          const isActive = activeItemId !== null && segment.itemIds.includes(activeItemId);
          const kindClass = segment.kind === 'unclear' ? 'hl-unclear' : 'hl-confirmed';
          const kindLabel = segment.kind === 'unclear' ? 'Unclear' : 'Confirmed';

          return (
            <button
              key={segment.key}
              type="button"
              ref={(el) => {
                for (const id of segment.itemIds) {
                  if (el) {
                    buttonRefs.current.set(id, el);
                  } else {
                    buttonRefs.current.delete(id);
                  }
                }
              }}
              className={`highlight-token ${kindClass}${isActive ? ' hl-active' : ''}`}
              title="Exact words from the client"
              aria-label={`${kindLabel} quote (${segment.labels.join(', ')}): "${segment.text}". Exact words from the client.`}
              aria-pressed={isActive}
              onClick={() => onSelectItem(segment.primaryItemId)}
            >
              {segment.text}
            </button>
          );
        })}
      </div>
    </section>
  );
});
