import type { Item, Status } from '../engine/types';
import { STATUS_OPTIONS, getStatusMeta } from './statusDisplay';

export interface ItemCardProps {
  item: Item;
  isActive?: boolean;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<Item, 'question' | 'reason' | 'label' | 'status'>>,
  ) => void;
  onDeleteItem: (id: string) => void;
  onShowInMessage?: (itemId: string) => void;
  cardRef?: (el: HTMLElement | null) => void;
}

function getKindBadge(kind: Item['kind']): { label: string; icon: string; className: string } {
  switch (kind) {
    case 'confirmed':
      return { label: 'CONFIRMED', icon: '✓', className: 'chip chip-confirmed' };
    case 'unclear':
      return { label: 'UNCLEAR', icon: '?', className: 'chip chip-unclear' };
    case 'missing':
      return { label: 'MISSING', icon: '!', className: 'chip chip-missing' };
  }
}

export function ItemCard({
  item,
  isActive = false,
  onUpdateItem,
  onDeleteItem,
  onShowInMessage,
  cardRef,
}: ItemCardProps) {
  const badge = getKindBadge(item.kind);
  const statusMeta = getStatusMeta(item.status);
  const hasSourceSpan = Boolean(item.quote !== undefined && item.span !== undefined);

  return (
    <article
      ref={cardRef}
      className={`item-card${isActive ? ' item-card-active' : ''}`}
      aria-label={`${badge.label}: ${item.label}`}
    >
      <div className="item-card-header">
        <div className="item-card-title-group">
          <span className={badge.className}>
            <span aria-hidden="true">{badge.icon}</span> {badge.label}
          </span>
          <strong className="item-label">{item.label}</strong>
          {item.matchCount && item.matchCount > 1 ? (
            <span className="meta-pill" title={`Matched ${item.matchCount} times in request`}>
              ×{item.matchCount}
            </span>
          ) : null}
          {item.manual ? <span className="meta-pill">added by you</span> : null}
        </div>
        <div className="item-card-actions">
          {hasSourceSpan && onShowInMessage ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onShowInMessage(item.id)}
            >
              Show in message
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onDeleteItem(item.id)}
            aria-label={`Delete ${item.label}`}
          >
            Delete
          </button>
        </div>
      </div>

      {item.quote !== undefined ? (
        <blockquote
          className={`quote-block${hasSourceSpan && onShowInMessage ? ' quote-block-clickable' : ''}`}
          title="Exact words from the client"
          onClick={hasSourceSpan && onShowInMessage ? () => onShowInMessage(item.id) : undefined}
        >
          &ldquo;{item.quote}&rdquo;
        </blockquote>
      ) : null}

      {item.kind === 'unclear' ? (
        <div className="item-field">
          <label htmlFor={`reason-${item.id}`} className="field-label-sm">
            Why unclear
          </label>
          <input
            id={`reason-${item.id}`}
            type="text"
            className="input-control"
            value={item.reason ?? ''}
            onChange={(e) => onUpdateItem(item.id, { reason: e.target.value })}
          />
        </div>
      ) : null}

      {item.readings && item.readings.length > 0 ? (
        <details className="readings-disclosure">
          <summary className="readings-summary">Possible readings (not facts)</summary>
          <ul className="readings-list">
            {item.readings.map((reading, index) => (
              <li key={`${item.id}-reading-${index}`}>{reading}</li>
            ))}
          </ul>
        </details>
      ) : null}

      {item.kind !== 'confirmed' ? (
        <div className="item-field">
          <label htmlFor={`question-${item.id}`} className="field-label-sm">
            <span className="chip chip-question">
              <span aria-hidden="true">Q</span> QUESTION
            </span>
          </label>
          <textarea
            id={`question-${item.id}`}
            className="input-control input-textarea-sm"
            rows={2}
            value={item.question ?? ''}
            onChange={(e) => onUpdateItem(item.id, { question: e.target.value })}
          />
        </div>
      ) : null}

      {item.answer ? (
        <div className="item-field">
          <span className="field-label-sm">Reply quote</span>
          <blockquote className="quote-block" title="Exact words from the client reply">
            &ldquo;{item.answer.text}&rdquo;
          </blockquote>
        </div>
      ) : null}

      <div className="item-status-row">
        <span className={statusMeta.chipClass}>
          <span aria-hidden="true">{statusMeta.icon}</span> {statusMeta.label}
        </span>
        <div className="item-card-actions">
          <label
            htmlFor={`status-${item.id}`}
            className="field-label-sm"
            style={{ marginBottom: 0 }}
          >
            Status
          </label>
          <select
            id={`status-${item.id}`}
            aria-label={`Status for ${item.label}`}
            className="select-control"
            value={item.status}
            onChange={(e) => onUpdateItem(item.id, { status: e.target.value as Status })}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </article>
  );
}
