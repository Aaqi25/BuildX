import { memo } from 'react';
import { buildNudgeMessage, buildPushbackReply } from '../engine/templates';
import type { Brief } from '../engine/types';
import { CopyButton } from './CopyButton';

export interface TemplatesProps {
  brief: Brief | null;
  onCopyText: (text: string, label: string) => void;
}

/**
 * Neutral nudge and pushback templates. Both are suggestions, never claims
 * about scope, cost, time, or authority (I11, I13).
 */
export const Templates = memo(function Templates({ brief, onCopyText }: TemplatesProps) {
  if (!brief) {
    return null;
  }
  const nudge = buildNudgeMessage(brief);
  const pushback = buildPushbackReply();

  return (
    <section className="panel" aria-labelledby="templates-heading">
      <div className="panel-header">
        <h2 id="templates-heading" className="panel-title">
          Follow-up templates
        </h2>
      </div>

      <div className="template-block">
        <label htmlFor="nudge-textarea" className="field-label-sm">
          Friendly nudge for open questions
        </label>
        <textarea
          id="nudge-textarea"
          className="request-textarea"
          rows={4}
          readOnly
          value={nudge}
        />
        <CopyButton
          label="Copy nudge"
          className="btn btn-copy btn-sm"
          onCopy={() => onCopyText(nudge, 'nudge message')}
        />
      </div>

      <div className="template-block">
        <label htmlFor="pushback-textarea" className="field-label-sm">
          Reply to &ldquo;it should be quick&rdquo; pushback
        </label>
        <textarea
          id="pushback-textarea"
          className="request-textarea"
          rows={4}
          readOnly
          value={pushback}
        />
        <CopyButton
          label="Copy pushback reply"
          className="btn btn-copy btn-sm"
          onCopy={() => onCopyText(pushback, 'pushback reply')}
        />
      </div>
    </section>
  );
});
