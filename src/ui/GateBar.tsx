import { memo } from 'react';
import { blockers, formatGateLabel, isReadyToQuote } from '../engine/gate';
import type { Brief } from '../engine/types';

export interface GateBarProps {
  brief: Brief | null;
  onSelectBlocker?: (itemId: string) => void;
}

export const GateBar = memo(function GateBar({ brief, onSelectBlocker }: GateBarProps) {
  if (!brief) {
    return (
      <div
        className="gate-bar"
        data-testid="gate-bar"
        role="region"
        aria-label="Ready-to-quote gate"
      >
        <div className="gate-bar-inner" aria-live="polite">
          <div className="gate-bar-row">
            <span className="gate-status-heading gate-idle-text">
              <span className="gate-status-dot gate-status-dot-idle" aria-hidden="true" />
              Paste a request to evaluate readiness before quoting.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const ready = isReadyToQuote(brief);
  const openBlockers = blockers(brief);
  const headline = formatGateLabel(brief);

  return (
    <div
      className={`gate-bar ${ready ? 'gate-bar-ready' : 'gate-bar-blocked'}`}
      data-testid="gate-bar"
      role="region"
      aria-label="Ready-to-quote gate"
    >
      <div className="gate-bar-inner" aria-live="polite">
        <div className="gate-bar-row">
          <div className="gate-status-heading">
            <span
              className={`gate-status-dot ${ready ? 'gate-status-dot-ready' : 'gate-status-dot-blocked'}`}
              aria-hidden="true"
            />
            <span className={`chip ${ready ? 'chip-confirmed' : 'chip-missing'}`}>
              <span aria-hidden="true">{ready ? '✓' : '!'}</span> {ready ? 'READY' : 'BLOCKED'}
            </span>
            <strong>{headline}</strong>
          </div>
          {!ready ? (
            <ul className="gate-blocker-list" aria-label="Open blockers">
              {openBlockers.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="gate-blocker-pill"
                    onClick={() => onSelectBlocker?.(item.id)}
                  >
                    {item.label} ({item.status})
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
});
