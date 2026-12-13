import { memo, useEffect, useState } from 'react';
import { TOP5_EMPTY_MESSAGE, formatTop5 } from '../engine/top5';
import type { Brief } from '../engine/types';
import { CopyButton } from './CopyButton';

export interface Top5Props {
  brief: Brief | null;
  onCopyText: (text: string, label: string) => void;
}

/**
 * Editable Top-5 client message panel (Section 5 F8 & Section 7.5).
 */
export const Top5 = memo(function Top5({ brief, onCopyText }: Top5Props) {
  const result = brief ? formatTop5(brief) : null;
  const generatedText = result ? result.text : '';
  const hasQuestions = Boolean(result && result.items.length > 0);

  const [editedText, setEditedText] = useState(generatedText);

  useEffect(() => {
    setEditedText(generatedText);
  }, [generatedText]);

  if (!brief) {
    return (
      <section className="panel" aria-labelledby="top5-heading">
        <h2 id="top5-heading" className="panel-title">
          Top-5 message
        </h2>
        <p className="empty-hint">
          Generate a brief to assemble a single send-ready paragraph with up to 5 top blockers.
        </p>
      </section>
    );
  }

  return (
    <section className="panel" aria-labelledby="top5-heading">
      <div className="panel-header">
        <h2 id="top5-heading" className="panel-title">
          Top-5 message
        </h2>
        <div className="item-card-actions">
          {hasQuestions && editedText !== generatedText ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditedText(generatedText)}
            >
              Reset
            </button>
          ) : null}
          <CopyButton
            label="Copy Top-5"
            className="btn btn-copy btn-sm"
            disabled={!hasQuestions}
            onCopy={() => onCopyText(editedText, 'Top-5 message')}
          />
        </div>
      </div>

      {!hasQuestions ? (
        <p className="empty-hint" data-testid="top5-empty">
          {TOP5_EMPTY_MESSAGE}
        </p>
      ) : (
        <div className="item-field">
          <label htmlFor="top5-textarea" className="field-label-sm">
            Single-paragraph message ready to edit and paste into chat ({result?.items.length}{' '}
            {result?.items.length === 1 ? 'question' : 'questions'})
          </label>
          <textarea
            id="top5-textarea"
            className="input-control input-textarea-sm"
            rows={5}
            value={editedText}
            onChange={(e) => setEditedText(e.target.value)}
          />
        </div>
      )}
    </section>
  );
});
