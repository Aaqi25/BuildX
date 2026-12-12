import { DEMO_SAMPLES } from './demoSamples';

export const LONG_INPUT_THRESHOLD = 20000;

export interface PasteBoxProps {
  value: string;
  onChange: (value: string) => void;
  onGenerate: () => void;
  onClear: () => void;
  validationMessage: string | null;
}

export function PasteBox({
  value,
  onChange,
  onGenerate,
  onClear,
  validationMessage,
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
          Notice: input is over {LONG_INPUT_THRESHOLD.toLocaleString()} characters ({value.length.toLocaleString()} chars). Analysis still works using exact offsets.
        </p>
      ) : null}

      {validationMessage ? (
        <p className="validation-message" role="status">
          {validationMessage}
        </p>
      ) : null}

      <div className="button-row">
        <button type="button" className="btn btn-primary" onClick={onGenerate}>
          Generate brief
        </button>
        <button type="button" className="btn btn-secondary" onClick={onClear}>
          Clear
        </button>
      </div>
    </section>
  );
}
