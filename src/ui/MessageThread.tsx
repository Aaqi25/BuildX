import { memo, useMemo } from 'react';
import type { Item, Message, Role } from '../engine/types';

export interface MessageThreadProps {
  raw: string;
  messages: Message[];
  items: Item[];
  activeItemId: string | null;
  onSelectItem: (itemId: string) => void;
}

const ROLE_CLASS: Record<Role, string> = {
  client: 'bubble-client',
  me: 'bubble-me',
  ignored: 'bubble-ignored',
  unknown: 'bubble-unknown',
};

const ROLE_LABEL: Record<Role, string> = {
  client: 'Client',
  me: 'You',
  ignored: 'Ignored',
  unknown: 'Unknown speaker',
};

interface Span {
  start: number;
  end: number;
  itemId: string;
  kind: Item['kind'];
  label: string;
}

function spansForMessage(message: Message, items: Item[]): Span[] {
  const spans: Span[] = [];
  for (const item of items) {
    if (item.manual || !item.span || item.kind === 'missing') continue;
    const all = item.allSpans && item.allSpans.length > 0 ? item.allSpans : [item.span];
    for (const [start, end] of all) {
      if (start >= message.bodySpan[0] && end <= message.bodySpan[1]) {
        spans.push({ start, end, itemId: item.id, kind: item.kind, label: item.label });
      }
    }
  }
  return spans.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
}

export const MessageThread = memo(function MessageThread({
  raw,
  messages,
  items,
  activeItemId,
  onSelectItem,
}: MessageThreadProps) {
  const messageEntries = useMemo(() => {
    return messages.map((message) => {
      const spans = spansForMessage(message, items);
      const bodyStart = message.bodySpan[0];
      const bodyEnd = message.bodySpan[1];
      const chunks: Array<{ key: string; text: string; span?: Span }> = [];
      let cursor = bodyStart;
      for (const span of spans) {
        if (span.start < cursor) continue;
        if (span.start > cursor) {
          chunks.push({
            key: `t-${cursor}-${span.start}`,
            text: raw.slice(cursor, span.start),
          });
        }
        chunks.push({
          key: `h-${span.start}-${span.end}`,
          text: raw.slice(span.start, span.end),
          span,
        });
        cursor = span.end;
      }
      if (cursor < bodyEnd) {
        chunks.push({ key: `t-${cursor}-${bodyEnd}`, text: raw.slice(cursor, bodyEnd) });
      }
      return { message, chunks };
    });
  }, [items, messages, raw]);

  if (messages.length === 0) {
    return null;
  }

  return (
    <section className="panel message-thread" aria-labelledby="message-thread-heading">
      <div className="panel-header">
        <h3 id="message-thread-heading" className="panel-title">
          Conversation
        </h3>
        <span className="field-label-sm">Click a highlight to jump to its brief item</span>
      </div>
      <ol className="message-list">
        {messageEntries.map(({ message, chunks }) => {
          const roleLabel = ROLE_LABEL[message.role];
          return (
            <li
              key={message.id}
              className={`message-bubble ${ROLE_CLASS[message.role]}`}
              data-testid="message-bubble"
            >
              <div className="message-meta">
                <strong className="message-speaker">{message.speaker}</strong>
                <span className="message-role-pill">{roleLabel}</span>
                {message.timestamp ? (
                  <span className="message-timestamp">{message.timestamp}</span>
                ) : null}
              </div>
              <div className="message-body">
                {chunks.length === 0 ? (
                  <span className="message-empty">(no text)</span>
                ) : (
                  chunks.map((chunk) => {
                    if (!chunk.span) {
                      return <span key={chunk.key}>{chunk.text}</span>;
                    }
                    const isActive = activeItemId !== null && chunk.span.itemId === activeItemId;
                    const kindClass = chunk.span.kind === 'unclear' ? 'hl-unclear' : 'hl-confirmed';
                    return (
                      <button
                        key={chunk.key}
                        type="button"
                        className={`highlight-token ${kindClass}${isActive ? ' hl-active' : ''}`}
                        title="Exact words from the client"
                        aria-pressed={isActive}
                        onClick={() => onSelectItem(chunk.span!.itemId)}
                      >
                        {chunk.text}
                      </button>
                    );
                  })
                )}
              </div>
              {!message.quotable ? (
                <div className="message-note">This message has no quotable text.</div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
});
