import { memo, useState } from 'react';
import {
  SCOPE_GUARD_HEADING,
  SCOPE_GUARD_LABEL,
  SCOPE_REPLY_DRAFT_HEADING,
  buildScopeReplyDraft,
  checkScope,
  formatScopeGuardText,
} from '../engine/scopeGuard';
import { loadLexicon } from '../engine/lexicon';
import type { Brief, ScopeGuardResult } from '../engine/types';
import { CopyButton } from './CopyButton';

export interface ScopeGuardProps {
  brief: Brief | null;
  onCopyText: (text: string, label: string) => void;
}

/**
 * Later request comparison panel (Section 5 F12 & Section 7.8).
 * Labels results "Not covered by any confirmed line" ("suggestions") and flags count differences
 * as "differs from confirmed line", with zero cost, time, or out-of-scope wording.
 */
export const ScopeGuard = memo(function ScopeGuard({ brief, onCopyText }: ScopeGuardProps) {
  const [laterText, setLaterText] = useState('');
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [result, setResult] = useState<ScopeGuardResult | null>(null);

  if (!brief) {
    return (
      <section className="panel" aria-labelledby="scope-heading">
        <h2 id="scope-heading" className="panel-title">
          Scope Guard
        </h2>
        <p className="empty-hint">
          Generate a brief on the Request tab before comparing a later client request.
        </p>
      </section>
    );
  }

  function handleCheckScope() {
    if (!brief) return;
    if (laterText.trim().length === 0) {
      setValidationMessage('Please paste a later request before checking.');
      return;
    }
    setValidationMessage(null);
    const lexicon = loadLexicon(brief.enabledPackIds ?? ['core-web'], brief.customWords ?? []);
    setResult(checkScope(brief, laterText, lexicon));
  }

  function handleClear() {
    setLaterText('');
    setValidationMessage(null);
    setResult(null);
  }

  const replyDraft = result ? buildScopeReplyDraft(result) : '';

  return (
    <section className="panel" aria-labelledby="scope-heading">
      <div className="panel-header">
        <h2 id="scope-heading" className="panel-title">
          Scope Guard
        </h2>
        {result ? (
          <CopyButton
            label="Copy summary"
            className="btn btn-secondary btn-sm"
            onCopy={() => onCopyText(formatScopeGuardText(result), 'Scope Guard summary')}
          />
        ) : null}
      </div>

      <label htmlFor="scope-textarea" className="field-label">
        Paste a later request
      </label>
      <textarea
        id="scope-textarea"
        className="request-textarea"
        rows={6}
        value={laterText}
        onChange={(e) => {
          setLaterText(e.target.value);
          if (e.target.value.trim().length > 0) {
            setValidationMessage(null);
          }
        }}
        placeholder="e.g. Also add a blog and make it 5 pages with a booking calendar."
      />

      {validationMessage ? (
        <p className="validation-message" role="status">
          {validationMessage}
        </p>
      ) : null}

      <div className="button-row">
        <button type="button" className="btn btn-inspect" onClick={handleCheckScope}>
          Check later request
        </button>
        <button type="button" className="btn btn-danger-subtle" onClick={handleClear}>
          Clear
        </button>
      </div>

      {result ? (
        <div className="brief-section" data-testid="scope-guard-results">
          <div className="scope-heading-row">
            <h3 className="panel-title">{SCOPE_GUARD_HEADING}</h3>
            <span className="meta-pill">{SCOPE_GUARD_LABEL}</span>
          </div>

          {result.uncovered.length === 0 && result.differences.length === 0 ? (
            <p className="empty-hint">
              Every detected item in the later request matches an existing confirmed line.
            </p>
          ) : (
            <div className="scope-section-list">
              {result.uncovered.map((item) => (
                <article key={item.id} className="scope-card">
                  <div className="item-card-title-group">
                    <span className="chip chip-unclear">
                      <span aria-hidden="true">?</span> {SCOPE_GUARD_LABEL}
                    </span>
                    <strong>{item.label}</strong>
                  </div>
                  <blockquote className="quote-block" title="Exact words from the later request">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                </article>
              ))}

              {result.differences.map((item) => (
                <article key={item.id} className="scope-card">
                  <div className="item-card-title-group">
                    <span className="chip chip-missing">
                      <span aria-hidden="true">!</span> DIFFERENCE
                    </span>
                    <strong>{item.label}</strong>
                  </div>
                  <blockquote className="quote-block" title="Exact words from the later request">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                  {item.differsFrom ? (
                    <p className="empty-hint" style={{ margin: 0 }}>
                      {item.differsFrom.detail}
                    </p>
                  ) : null}
                </article>
              ))}
            </div>
          )}

          {result.covered.length > 0 ? (
            <div className="brief-section">
              <h4 className="field-label-sm" style={{ fontWeight: 650 }}>
                Already covered by confirmed lines ({result.covered.length})
              </h4>
              <div className="scope-section-list">
                {result.covered.map((item) => (
                  <article key={item.id} className="scope-card">
                    <div className="item-card-title-group">
                      <span className="chip chip-confirmed">
                        <span aria-hidden="true">✓</span> Covered
                      </span>
                      <strong>{item.label}</strong>
                    </div>
                    <blockquote className="quote-block">&ldquo;{item.quote}&rdquo;</blockquote>
                    {item.coveredBy ? (
                      <p className="empty-hint" style={{ margin: 0 }}>
                        {item.coveredBy.reason}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {result && result.signals.length > 0 ? (
        <div className="brief-section" data-testid="scope-signals">
          <h4 className="field-label-sm" style={{ fontWeight: 650 }}>
            Wording signals (not conclusions) ({result.signals.length})
          </h4>
          <ul className="signal-list">
            {result.signals.map((signal) => (
              <li key={signal.id} className="signal-row">
                <span className="chip chip-unclear">{signal.kind}</span>
                <strong>&ldquo;{signal.phrase}&rdquo;</strong>
                <span className="empty-hint" style={{ margin: 0 }}>
                  {signal.note}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result ? (
        <div className="brief-section" data-testid="scope-reply-draft">
          <div className="panel-header">
            <h4 className="field-label-sm" style={{ fontWeight: 650 }}>
              {SCOPE_REPLY_DRAFT_HEADING}
            </h4>
            <CopyButton
              label="Copy draft reply"
              className="btn btn-secondary btn-sm"
              onCopy={() => onCopyText(replyDraft, 'draft reply')}
            />
          </div>
          <label htmlFor="scope-reply-draft" className="sr-only">
            Neutral reply draft
          </label>
          <textarea
            id="scope-reply-draft"
            className="request-textarea"
            rows={6}
            readOnly
            value={replyDraft}
          />
        </div>
      ) : null}
    </section>
  );
});
