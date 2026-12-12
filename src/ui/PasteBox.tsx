import { useEffect, useRef, useState } from 'react';
import { AI_CONSENT_NOTICE } from '../ai/prompt';
import type { AiProviderKind } from '../ai/providers';
import {
  SPEECH_UNSUPPORTED_NOTE,
  appendTranscript,
  createSpeechController,
  type SpeechController,
  type SpeechState,
  type SpeechWindowLike,
} from '../voice/speech';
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
  speechWindow?: SpeechWindowLike | null;
  aiState?: AiControlsState;
  onAiStateChange?: (patch: Partial<AiControlsState>) => void;
  aiToggleRef?: React.RefObject<HTMLInputElement>;
}

export function PasteBox({
  value,
  onChange,
  onGenerate,
  onClear,
  validationMessage,
  speechWindow,
  aiState,
  onAiStateChange,
  aiToggleRef,
}: PasteBoxProps) {
  const isLongInput = value.length > LONG_INPUT_THRESHOLD;

  const latestValueRef = useRef(value);
  latestValueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const controllerRef = useRef<SpeechController | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speechState, setSpeechState] = useState<SpeechState>('unsupported');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [showUnsupportedNote, setShowUnsupportedNote] = useState(false);

  useEffect(() => {
    const controller = createSpeechController({
      windowObj: speechWindow,
      onTranscript: (transcript, isFinal) => {
        if (isFinal) {
          onChangeRef.current(appendTranscript(latestValueRef.current, transcript));
        }
      },
      onStateChange: (nextState) => {
        setSpeechState(nextState);
      },
      onError: (msg) => {
        setSpeechError(msg);
      },
    });
    controllerRef.current = controller;
    setSpeechSupported(controller.isSupported());
    setSpeechState(controller.getState());

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [speechWindow]);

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

  function handleToggleVoice() {
    const controller = controllerRef.current;
    if (!controller) {
      return;
    }
    setSpeechError(null);
    if (speechState === 'listening') {
      controller.stop();
    } else {
      controller.start();
    }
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

      <label htmlFor="request-textarea" className="field-label">
        Paste the client&apos;s message, email, or chat thread
      </label>
      <textarea
        id="request-textarea"
        className="request-textarea"
        rows={9}
        value={value}
        onChange={(e) => onChange(e.target.value)}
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

      {speechError ? (
        <p className="validation-message" role="status">
          Voice input error: {speechError}
        </p>
      ) : null}

      <div className="button-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onGenerate}
          disabled={effectiveAi.busy}
        >
          {effectiveAi.busy ? 'Generating…' : 'Generate brief'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onClear}>
          Clear
        </button>

        {speechSupported ? (
          <button
            type="button"
            className={`btn btn-sm ${speechState === 'listening' ? 'btn-active-voice' : 'btn-secondary'}`}
            aria-pressed={speechState === 'listening'}
            onClick={handleToggleVoice}
          >
            <span aria-hidden="true">🎤</span>{' '}
            {speechState === 'listening' ? 'Stop voice' : 'Voice input'}
          </button>
        ) : (
          <div className="voice-unsupported-wrap">
            <span
              tabIndex={0}
              className="voice-info-trigger"
              aria-describedby="voice-unsupported-note"
              onMouseEnter={() => setShowUnsupportedNote(true)}
              onMouseLeave={() => setShowUnsupportedNote(false)}
              onFocus={() => setShowUnsupportedNote(true)}
              onBlur={() => setShowUnsupportedNote(false)}
            >
              Voice unavailable
            </span>
            {showUnsupportedNote ? (
              <span
                id="voice-unsupported-note"
                role="tooltip"
                className="voice-unsupported-tooltip"
              >
                {SPEECH_UNSUPPORTED_NOTE}
              </span>
            ) : null}
          </div>
        )}

        {onAiStateChange ? (
          <label className="ai-toggle-label">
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
                  className="input-control"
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
}
