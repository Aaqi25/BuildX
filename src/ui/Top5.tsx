import { useEffect, useState } from 'react';
import { TOP5_EMPTY_MESSAGE, formatTop5 } from '../engine/top5';
import type { Brief } from '../engine/types';

export interface Top5Props {
  brief: Brief | null;
  onCopyText: (text: string, label: string) => void;
}

export function Top5({ brief, onCopyText }: Top5Props) {
  const generated = brief ? formatTop5(brief) : null;
  const generatedText = generated?.text ?? '';
  const [draftText, setDraftText] = useState(generatedText);

  useEffect(() => {
    setDraftText(generatedText);
  }, [generatedText]);

  if (!brief || !generated) {
    return (
      <section className="panel" aria-labelledby="top5-heading">
        <h2 id="top5-heading" className="panel-title">
          Top-5 message
        </h2>
        <p className="empty-hint">
          Generate a brief to assemble a single send-ready paragraph of the top 5 blocking questions.
        </p>
      </section>
    );
  }

  const hasBlockers = generated.questions.length > 0;
  const isModified = draftText !== generatedText;

  return (
    <section className="panel" aria-labelledby="top5-heading">
      <div className="panel-header">
        <h2 id="top5-heading" className="panel-title">
          Top-5 message
        </h2>
        {hasBlockers ? (
          <span className="meta-pill">
            {generated.questions.length} {generated.questions.length === 1 ? 'question' : 'questions'}
          </span>
        ) : null}
      </div>

      {!hasBlockers ? (
        <p className="empty-hint" role="status">
          {TOP5_EMPTY_MESSAGE}
        </p>
      ) : (
        <>
          <label htmlFor="top5-message-textarea" className="field-label">
            Ranked single-paragraph message to copy and send (editable)
          </label>
          <textarea
            id="top5-message-textarea"
            className="request-textarea top5-textarea"
            rows={4}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
          />
          <div className="button-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onCopyText(draftText, 'Top-5 message')}
            >
              Copy Top-5 message
            </button>
            {isModified ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setDraftText(generatedText)}
              >
                Reset
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
