import { useMemo, useState } from 'react';
import { PACK_CATALOGUE, stableHash, validateCustomWord } from '../engine/index.ts';
import type { RiskWordEntry } from '../engine/types';

export interface LexiconSettingsProps {
  enabledPackIds: string[];
  customWords: RiskWordEntry[];
  onApply: (packIds: string[], customWords: RiskWordEntry[]) => void;
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function LexiconSettings({ enabledPackIds, customWords, onApply }: LexiconSettingsProps) {
  const initialPacks = enabledPackIds.length > 0 ? enabledPackIds : ['core-web'];
  const [selectedPacks, setSelectedPacks] = useState<string[]>(initialPacks);
  const [words, setWords] = useState<RiskWordEntry[]>(customWords);
  const [label, setLabel] = useState('');
  const [phrases, setPhrases] = useState('');
  const [question, setQuestion] = useState('');
  const [severity, setSeverity] = useState(3);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const activePacks = useMemo(
    () => PACK_CATALOGUE.filter((pack) => selectedPacks.includes(pack.id)),
    [selectedPacks],
  );

  function togglePack(packId: string) {
    setSelectedPacks((prev) =>
      prev.includes(packId) ? prev.filter((id) => id !== packId) : [...prev, packId],
    );
    setStatus(null);
  }

  function handleAddWord(e: React.FormEvent) {
    e.preventDefault();
    const phraseList = splitList(phrases);
    const trimmedLabel = label.trim();
    const trimmedQuestion = question.trim();
    if (trimmedLabel.length === 0 || phraseList.length === 0 || trimmedQuestion.length === 0) {
      setErrors(['Label, at least one phrase, and a question are required.']);
      return;
    }
    const candidate: RiskWordEntry = {
      id: `custom-${stableHash(`${trimmedLabel}:${phraseList.join('|')}`)}`,
      label: trimmedLabel,
      phrases: phraseList,
      patterns: phraseList,
      severity,
      reason: 'Added by you as a possible unclear phrase.',
      readings: ['A specific choice', 'A general preference'],
      question: trimmedQuestion,
    };
    const result = validateCustomWord(candidate);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    setWords((prev) => [...prev, candidate]);
    setLabel('');
    setPhrases('');
    setQuestion('');
    setStatus('Custom word added; apply to re-check the request.');
  }

  function handleApply() {
    const packs = selectedPacks.length > 0 ? selectedPacks : ['core-web'];
    onApply(packs, words);
    setStatus('Lexicon applied and quotes re-checked.');
  }

  return (
    <section className="panel lexicon-settings" aria-labelledby="lexicon-heading">
      <div className="panel-header">
        <h2 id="lexicon-heading" className="panel-title">
          Word packs and custom words
        </h2>
        <button type="button" className="btn btn-commit btn-sm" onClick={handleApply}>
          Apply word packs
        </button>
      </div>
      <p className="empty-hint">
        Packs are literal phrase lists, never code. Unreviewed packs are marked and may miss local
        usage.
      </p>

      <fieldset className="pack-fieldset">
        <legend className="field-label-sm">Enabled packs ({activePacks.length})</legend>
        <ul className="pack-list">
          {PACK_CATALOGUE.map((pack) => {
            const id = `pack-${pack.id}`;
            return (
              <li key={pack.id} className="pack-row">
                <input
                  id={id}
                  type="checkbox"
                  checked={selectedPacks.includes(pack.id)}
                  onChange={() => togglePack(pack.id)}
                />
                <label htmlFor={id}>
                  {pack.name} <span className="field-label-sm">({pack.language})</span>
                </label>
                {!pack.reviewed ? (
                  <span className="meta-pill meta-pill-warn">unreviewed</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </fieldset>

      {words.length > 0 ? (
        <div className="brief-section">
          <h3 className="field-label-sm" style={{ fontWeight: 650 }}>
            Your custom words ({words.length})
          </h3>
          <ul className="pack-list">
            {words.map((word) => (
              <li key={word.id} className="pack-row">
                <strong>{word.label}</strong>
                <span className="field-label-sm">{word.phrases.join(', ')}</span>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => setWords((prev) => prev.filter((item) => item.id !== word.id))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form className="custom-word-form" onSubmit={handleAddWord}>
        <h3 className="field-label-sm" style={{ fontWeight: 650 }}>
          Add a custom word
        </h3>
        <label htmlFor="custom-label" className="field-label-sm">
          Label
        </label>
        <input
          id="custom-label"
          className="input-control"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. premium-looking"
        />
        <label htmlFor="custom-phrases" className="field-label-sm">
          Literal phrases (comma separated)
        </label>
        <input
          id="custom-phrases"
          className="input-control"
          value={phrases}
          onChange={(e) => setPhrases(e.target.value)}
          placeholder="premium-looking, high-end"
        />
        <label htmlFor="custom-question" className="field-label-sm">
          Question to ask
        </label>
        <input
          id="custom-question"
          className="input-control"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="What should feel premium about it?"
        />
        <label htmlFor="custom-severity" className="field-label-sm">
          Severity (1–5)
        </label>
        <select
          id="custom-severity"
          className="select-control"
          value={severity}
          onChange={(e) => setSeverity(Number(e.target.value))}
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-inspect-soft btn-sm">
          Add custom word
        </button>
      </form>

      {errors.length > 0 ? (
        <ul className="validation-message" role="alert">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      {status ? (
        <p className="validation-message" role="status">
          {status}
        </p>
      ) : null}
    </section>
  );
}
