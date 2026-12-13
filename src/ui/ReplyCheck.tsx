import { useState } from 'react';
import { checkAnswers } from '../engine/answerCheck';
import type { AnswerEvaluation, Brief, Status } from '../engine/types';
import { STATUS_OPTIONS, getStatusMeta } from './statusDisplay';

export interface ReplyCheckProps {
  brief: Brief | null;
  onApplyReply: (updatedBrief: Brief) => void;
  onOverrideStatus: (
    itemId: string,
    status: Status,
    matchedAnswer?: { text: string; span: [number, number]; replyIndex?: number },
  ) => void;
}

export function ReplyCheck({ brief, onApplyReply, onOverrideStatus }: ReplyCheckProps) {
  const [replyText, setReplyText] = useState('');
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [evaluations, setEvaluations] = useState<AnswerEvaluation[]>([]);
  const [checkedReplyIndex, setCheckedReplyIndex] = useState<number | null>(null);

  if (!brief) {
    return (
      <section className="panel" aria-labelledby="reply-heading">
        <h2 id="reply-heading" className="panel-title">
          Answer Check
        </h2>
        <p className="empty-hint">
          Generate a brief on the Request tab before checking a client&apos;s reply.
        </p>
      </section>
    );
  }

  function handleCheckReply() {
    if (!brief) return;
    if (replyText.trim().length === 0) {
      setValidationMessage("Please paste the client's reply before checking.");
      return;
    }
    setValidationMessage(null);
    const result = checkAnswers(brief, replyText);
    setEvaluations(result.evaluations);
    setCheckedReplyIndex(result.brief.replyHistory.length - 1);
    onApplyReply(result.brief);
  }

  function handleClear() {
    setReplyText('');
    setValidationMessage(null);
    setEvaluations([]);
    setCheckedReplyIndex(null);
  }

  const itemById = new Map(brief.items.map((item) => [item.id, item]));

  return (
    <section className="panel" aria-labelledby="reply-heading">
      <div className="panel-header">
        <h2 id="reply-heading" className="panel-title">
          Answer Check
        </h2>
      </div>

      <label htmlFor="reply-textarea" className="field-label">
        Paste the client&apos;s reply
      </label>
      <textarea
        id="reply-textarea"
        className="request-textarea"
        rows={6}
        value={replyText}
        onChange={(e) => {
          setReplyText(e.target.value);
          if (e.target.value.trim().length > 0) {
            setValidationMessage(null);
          }
        }}
        placeholder="e.g. By 20 February. Pages: home, about, contact. I'll send the content."
      />

      {validationMessage ? (
        <p className="validation-message" role="status">
          {validationMessage}
        </p>
      ) : null}

      <div className="button-row">
        <button type="button" className="btn btn-inspect" onClick={handleCheckReply}>
          Check reply
        </button>
        <button type="button" className="btn btn-danger-subtle" onClick={handleClear}>
          Clear
        </button>
      </div>

      {evaluations.length > 0 ? (
        <div className="brief-section" aria-label="Reply evaluation results">
          <h3 className="panel-title" style={{ marginBottom: '8px' }}>
            Reply classification ({evaluations.length})
          </h3>
          <ul className="eval-list">
            {evaluations.map((ev) => {
              const item = itemById.get(ev.itemId);
              const currentStatus = item?.status ?? ev.status;
              const statusMeta = getStatusMeta(currentStatus);
              const matchedAnswer =
                ev.matchedText !== undefined &&
                ev.matchedSpan !== undefined &&
                checkedReplyIndex !== null
                  ? {
                      text: ev.matchedText,
                      span: ev.matchedSpan,
                      replyIndex: checkedReplyIndex,
                    }
                  : undefined;

              return (
                <li key={ev.itemId} className="eval-row">
                  <div className="eval-row-header">
                    <div className="item-card-title-group">
                      <strong>{item?.label ?? ev.itemId}</strong>
                      <span className={statusMeta.chipClass}>
                        <span aria-hidden="true">{statusMeta.icon}</span> {statusMeta.label}
                      </span>
                    </div>
                    <div className="item-card-actions">
                      <label htmlFor={`reply-status-${ev.itemId}`} className="sr-only">
                        Override status for {item?.label ?? ev.itemId}
                      </label>
                      <select
                        id={`reply-status-${ev.itemId}`}
                        aria-label={`Override status for ${item?.label ?? ev.itemId}`}
                        className="select-control"
                        value={currentStatus}
                        onChange={(e) =>
                          onOverrideStatus(ev.itemId, e.target.value as Status, matchedAnswer)
                        }
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {matchedAnswer && currentStatus !== 'settled' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOverrideStatus(ev.itemId, 'settled', matchedAnswer)}
                        >
                          Attach &amp; settle
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="empty-hint" style={{ margin: 0 }}>
                    {ev.reason}
                  </p>
                  {ev.matchedText ? (
                    <blockquote className="quote-block" title="Exact words from the client reply">
                      &ldquo;{ev.matchedText}&rdquo;
                    </blockquote>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="brief-section">
        <h3 className="panel-title" style={{ marginBottom: '8px' }}>
          Reply history ({brief.replyHistory.length})
        </h3>
        {brief.replyHistory.length === 0 ? (
          <p className="empty-hint">No client replies checked yet.</p>
        ) : (
          <ul className="history-list">
            {[...brief.replyHistory].reverse().map((entry, idx) => (
              <li key={`${entry.at}-${idx}`} className="history-row">
                <span className="field-label-sm">
                  Reply #{brief.replyHistory.length - idx} &middot; {entry.at}
                </span>
                <blockquote className="quote-block">{entry.text}</blockquote>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
