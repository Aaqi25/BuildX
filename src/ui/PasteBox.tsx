import { memo } from 'react';
import { AI_CONSENT_NOTICE } from '../ai/prompt';
import type { AiProviderKind } from '../ai/providers';
import { DEMO_SAMPLES } from './demoSamples';

export const LONG_INPUT_THRESHOLD = 20000;

export interface AiControlsState {
  enabled: boolean;
  consentAccepted: boolean;
  providerKind: AiProviderKind;
  endpoint: string;
  model: string;
  apiKey: string;
  busy: boolean;
  notice: string | null;
}

export const DEFAULT_AI_CONTROLS_STATE: AiControlsState = {
  enabled: false,
  consentAccepted: false,
  providerKind: 'openai',
  endpoint: '',
  model: '',
  apiKey: '',
  busy: false,
  notice: null,
};

export interface PasteBoxProps {
  value: string;
  onChange: (value: string) => void;
  onGenerate: () => void;
  onClear: () => void;
  validationMessage: string | null;
  aiState?: AiControlsState;
  onAiStateChange?: (patch: Partial<AiControlsState>) => void;
  aiToggleRef?: React.RefObject<HTMLInputElement>;
}

export const PasteBox = memo(function PasteBox({
  value,
  onChange,
  onGenerate,
  onClear,
  validationMessage,
  aiState,
  onAiStateChange,
  aiToggleRef,
}: PasteBoxProps) {
  const isLongInput = value.length > LONG_INPUT_THRESHOLD;

  function handleSampleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const sampleId = event.target.value;
    if (!sampleId) {
      return;
    }
    const found = DEMO_SAMPLES.find((sample) => sample.id === sampleId);
    if (found) {
      onChange(found.text);
    }
    event.target.value = '';
  }

  const effectiveAi = aiState ?? DEFAULT_AI_CONTROLS_STATE;

  return (
    <section className="panel" aria-labelledby="paste-heading">
      <div className="panel-header">
        <h2 id="paste-heading" className="panel-title">
          Client request
        </h2>
        <div className="sample-picker">
          <label htmlFor="load-sample-select" className="sr-only">
            Load sample request
          </label>
          <select
            id="load-sample-select"
            className="select-control"
            defaultValue=""
            onChange={handleSampleChange}
            aria-label="Load sample"
          >
            <option value="" disabled>
              Load sample…
            </option>
            {DEMO_SAMPLES.map((sample) => (
              <option key={sample.id} value={sample.id}>
                {sample.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field-label-row">
        <label htmlFor="request-textarea" className="field-label">
          Paste the client&apos;s message, email, or chat thread
        </label>
        <span className="kbd-hint" aria-hidden="true">
          <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to generate
        </span>
      </div>
      <textarea
        id="request-textarea"
        className="request-textarea"
        rows={9}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !effectiveAi.busy) {
            e.preventDefault();
            onGenerate();
          }
        }}
        placeholder="e.g. Build a modern website quickly."
      />

      {isLongInput ? (
        <p className="notice-banner" role="status">
          Notice: input is over {LONG_INPUT_THRESHOLD.toLocaleString()} characters (
          {value.length.toLocaleString()} chars). Analysis still works using exact offsets.
        </p>
      ) : null}

      {validationMessage ? (
        <p className="validation-message" role="status">
          {validationMessage}
        </p>
      ) : null}

      <div className="button-row">
        <button
          type="button"
          className={`btn btn-primary${effectiveAi.busy ? ' btn-busy' : ''}`}
          onClick={onGenerate}
          disabled={effectiveAi.busy}
        >
          <svg
            aria-hidden="true"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7L12 3z" />
          </svg>
          {effectiveAi.busy ? 'Generating…' : 'Generate brief'}
        </button>
        <button type="button" className="btn btn-danger-subtle" onClick={onClear}>
          Clear
        </button>

        {onAiStateChange ? (
          <label
            className={`ai-toggle-label${effectiveAi.enabled ? ' ai-toggle-label-active' : ''}`}
          >
            <input
              ref={aiToggleRef}
              type="checkbox"
              checked={effectiveAi.enabled}
              onChange={(e) => {
                const nextEnabled = e.target.checked;
                onAiStateChange({
                  enabled: nextEnabled,
                  notice: null,
                  ...(nextEnabled ? {} : { consentAccepted: false, apiKey: '' }),
                });
              }}
            />
            AI enhancer
          </label>
        ) : null}
      </div>

      {onAiStateChange && effectiveAi.enabled ? (
        <div className="brief-section" aria-label="Optional AI enhancer settings">
          <div className="info-banner" role="region" aria-label="AI enhancer privacy notice">
            <p style={{ margin: '0 0 8px' }}>{AI_CONSENT_NOTICE}</p>
            {!effectiveAi.consentAccepted ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onAiStateChange({ consentAccepted: true, notice: null })}
              >
                I understand and accept
              </button>
            ) : (
              <span className="chip chip-confirmed">
                <span aria-hidden="true">✓</span> Consent accepted (key kept in memory only)
              </span>
            )}
          </div>

          {effectiveAi.consentAccepted ? (
            <div className="ai-panel-grid">
              <div>
                <label htmlFor="ai-provider-select" className="field-label-sm">
                  Provider
                </label>
                <select
                  id="ai-provider-select"
                  className="select-control select-control-full"
                  value={effectiveAi.providerKind}
                  onChange={(e) =>
                    onAiStateChange({ providerKind: e.target.value as AiProviderKind })
                  }
                >
                  <option value="openai">OpenAI-compatible</option>
                  <option value="anthropic">Anthropic</option>
                  <option value="custom">Custom endpoint</option>
                </select>
              </div>
              <div>
                <label htmlFor="ai-api-key" className="field-label-sm">
                  API key (memory only)
                </label>
                <input
                  id="ai-api-key"
                  type="password"
                  autoComplete="off"
                  className="input-control"
                  placeholder="Enter key for this session…"
                  value={effectiveAi.apiKey}
                  onChange={(e) => onAiStateChange({ apiKey: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="ai-model-input" className="field-label-sm">
                  Model (optional)
                </label>
                <input
                  id="ai-model-input"
                  type="text"
                  className="input-control"
                  placeholder="Default model"
                  value={effectiveAi.model}
                  onChange={(e) => onAiStateChange({ model: e.target.value })}
                />
              </div>
              {effectiveAi.providerKind === 'custom' ? (
                <div>
                  <label htmlFor="ai-endpoint-input" className="field-label-sm">
                    Custom endpoint URL
                  </label>
                  <input
                    id="ai-endpoint-input"
                    type="url"
                    className="input-control"
                    placeholder="https://…"
                    value={effectiveAi.endpoint}
                    onChange={(e) => onAiStateChange({ endpoint: e.target.value })}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {effectiveAi.notice ? (
            <p className="notice-banner" role="status">
              {effectiveAi.notice}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
});
