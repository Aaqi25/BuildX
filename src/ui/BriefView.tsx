import { memo, useEffect, useRef, useState } from 'react';
import type { Brief, Deliverable, Item, Status } from '../engine/types';
import { exportBriefToText } from '../storage/export';
import { CopyButton } from './CopyButton';
import { ItemCard } from './ItemCard';
import { STATUS_OPTIONS, getStatusMeta } from './statusDisplay';

export interface BriefViewProps {
  brief: Brief | null;
  activeItemId?: string | null;
  itemFocusTick?: number;
  onShowInMessage?: (itemId: string) => void;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<Item, 'question' | 'reason' | 'label' | 'status'>>,
  ) => void;
  onDeleteItem: (id: string) => void;
  onAddManualQuestion: (label: string, question: string) => void;
  onUpdateDeliverable: (id: string, text: string) => void;
  onDeleteDeliverable: (id: string) => void;
  onAddDeliverable: (text: string) => void;
  onCopyText: (text: string, label: string) => void;
}

type SectionKey = 'confirmed' | 'unclear' | 'missing' | 'deliverables' | 'questions';

function formatConfirmedSectionText(items: Item[]): string {
  if (items.length === 0) {
    return '1. Confirmed requirements\n- None';
  }
  return [
    '1. Confirmed requirements',
    ...items.map((item) => `- [CONFIRMED] ${item.label}: "${item.quote ?? ''}"`),
  ].join('\n');
}

function formatUnclearSectionText(items: Item[]): string {
  if (items.length === 0) {
    return '2. Unclear wording\n- None';
  }
  const lines = ['2. Unclear wording'];
  for (const item of items) {
    lines.push(`- [UNCLEAR] ${item.label} ("${item.quote ?? ''}")`);
    if (item.reason) {
      lines.push(`  Reason: ${item.reason}`);
    }
    if (item.question) {
      lines.push(`  [QUESTION] ${item.question}`);
    }
  }
  return lines.join('\n');
}

function formatMissingSectionText(items: Item[]): string {
  if (items.length === 0) {
    return '3. Missing decisions\n- None';
  }
  const lines = ['3. Missing decisions'];
  for (const item of items) {
    lines.push(`- [MISSING] ${item.label}`);
    if (item.question) {
      lines.push(`  [QUESTION] ${item.question}`);
    }
  }
  return lines.join('\n');
}

function formatDeliverablesSectionText(deliverables: Deliverable[]): string {
  if (deliverables.length === 0) {
    return '4. Deliverables checklist\n- None';
  }
  return [
    '4. Deliverables checklist',
    ...deliverables.map((d) => {
      const tags: string[] = [];
      if (d.tbc) tags.push('TBC');
      if (d.manual) tags.push('added by you');
      return `- ${d.text}${tags.length > 0 ? ` [${tags.join(', ')}]` : ''}`;
    }),
  ].join('\n');
}

function formatQuestionsSectionText(items: Item[]): string {
  if (items.length === 0) {
    return '';
  }
  return items.map((item, idx) => `${idx + 1}. ${(item.question ?? '').trim()}`).join('\n');
}

export const BriefView = memo(function BriefView({
  brief,
  activeItemId = null,
  itemFocusTick = 0,
  onShowInMessage,
  onUpdateItem,
  onDeleteItem,
  onAddManualQuestion,
  onUpdateDeliverable,
  onDeleteDeliverable,
  onAddDeliverable,
  onCopyText,
}: BriefViewProps) {
  const [collapsed, setCollapsed] = useState<Record<SectionKey, boolean>>({
    confirmed: false,
    unclear: false,
    missing: false,
    deliverables: false,
    questions: false,
  });

  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const [newQuestionLabel, setNewQuestionLabel] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newDeliverableText, setNewDeliverableText] = useState('');

  useEffect(() => {
    if (!brief || !activeItemId || itemFocusTick === 0) {
      return;
    }
    const targetItem = brief.items.find((i) => i.id === activeItemId);
    if (targetItem) {
      const sectionKey: SectionKey =
        targetItem.kind === 'confirmed'
          ? 'confirmed'
          : targetItem.kind === 'unclear'
            ? 'unclear'
            : targetItem.manual
              ? 'questions'
              : 'missing';
      setCollapsed((prev) => (prev[sectionKey] ? { ...prev, [sectionKey]: false } : prev));
    }
    const el = cardRefs.current.get(activeItemId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeItemId, brief, itemFocusTick]);

  if (!brief) {
    return (
      <section className="panel onboarding-card" aria-labelledby="brief-heading">
        <div>
          <h2 id="brief-heading" className="panel-title">
            Draft brief
          </h2>
          <p className="empty-hint">
            Paste a client request on the left (or pick a sample) and click{' '}
            <strong>Generate brief</strong> to verify every quote and surface missing decisions.
          </p>
        </div>
        <ol className="onboarding-steps">
          <li className="onboarding-step">
            <span className="onboarding-step-num" aria-hidden="true">
              1
            </span>
            <div>
              <span className="onboarding-step-title">Verify quotes</span>
              <span className="onboarding-step-desc">
                Every confirmed or unclear item links straight back to the client&apos;s exact
                words.
              </span>
            </div>
          </li>
          <li className="onboarding-step">
            <span className="onboarding-step-num" aria-hidden="true">
              2
            </span>
            <div>
              <span className="onboarding-step-title">Send Top-5 questions</span>
              <span className="onboarding-step-desc">
                Copy a single send-ready paragraph under Messages to clear open blockers.
              </span>
            </div>
          </li>
          <li className="onboarding-step">
            <span className="onboarding-step-num" aria-hidden="true">
              3
            </span>
            <div>
              <span className="onboarding-step-title">Lock an Agreement Snapshot</span>
              <span className="onboarding-step-desc">
                Save a versioned snapshot before quoting and check later requests against it.
              </span>
            </div>
          </li>
        </ol>
      </section>
    );
  }

  const confirmed = brief.items.filter((item) => item.kind === 'confirmed');
  const unclear = brief.items.filter((item) => item.kind === 'unclear');
  const missing = brief.items.filter((item) => item.kind === 'missing' && !item.manual);
  const questions = brief.items.filter(
    (item) =>
      (item.kind === 'unclear' || item.kind === 'missing') &&
      typeof item.question === 'string' &&
      item.question.trim().length > 0,
  );

  function toggleSection(key: SectionKey) {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleAddQuestionSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = newQuestionText.trim();
    if (!q) {
      return;
    }
    const lbl = newQuestionLabel.trim() || 'Custom question';
    onAddManualQuestion(lbl, q);
    setNewQuestionLabel('');
    setNewQuestionText('');
  }

  function handleAddDeliverableSubmit(e: React.FormEvent) {
    e.preventDefault();
    const txt = newDeliverableText.trim();
    if (!txt) {
      return;
    }
    onAddDeliverable(txt);
    setNewDeliverableText('');
  }

  return (
    <section className="panel" aria-labelledby="brief-heading">
      <div className="panel-header">
        <h2 id="brief-heading" className="panel-title">
          Draft brief
        </h2>
        <CopyButton
          label="Copy whole brief"
          className="btn btn-copy btn-sm"
          onCopy={() => onCopyText(exportBriefToText(brief), 'whole brief')}
        />
      </div>

      {unclear.length === 0 ? (
        <p className="notice-banner" role="status">
          No known risk words found. Language support is English-first.
        </p>
      ) : null}

      {/* 1. Confirmed requirements */}
      <div className="brief-section">
        <div className="brief-section-header">
          <button
            type="button"
            className="collapse-toggle"
            aria-expanded={!collapsed.confirmed}
            onClick={() => toggleSection('confirmed')}
          >
            <span aria-hidden="true">{collapsed.confirmed ? '▸' : '▾'}</span> 1. Confirmed
            requirements ({confirmed.length})
          </button>
          <CopyButton
            label="Copy section"
            className="btn btn-ghost btn-sm"
            onCopy={() =>
              onCopyText(formatConfirmedSectionText(confirmed), 'Confirmed requirements')
            }
          />
        </div>
        {!collapsed.confirmed ? (
          <div className="brief-section-body">
            {confirmed.length === 0 ? (
              <p className="empty-hint">No confirmed items extracted from this request.</p>
            ) : (
              confirmed.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  isActive={activeItemId === item.id}
                  onShowInMessage={onShowInMessage}
                  cardRef={(el) => {
                    if (el) cardRefs.current.set(item.id, el);
                    else cardRefs.current.delete(item.id);
                  }}
                  onUpdateItem={onUpdateItem}
                  onDeleteItem={onDeleteItem}
                />
              ))
            )}
          </div>
        ) : null}
      </div>

      {/* 2. Unclear wording */}
      <div className="brief-section">
        <div className="brief-section-header">
          <button
            type="button"
            className="collapse-toggle"
            aria-expanded={!collapsed.unclear}
            onClick={() => toggleSection('unclear')}
          >
            <span aria-hidden="true">{collapsed.unclear ? '▸' : '▾'}</span> 2. Unclear wording (
            {unclear.length})
          </button>
          <CopyButton
            label="Copy section"
            className="btn btn-ghost btn-sm"
            onCopy={() => onCopyText(formatUnclearSectionText(unclear), 'Unclear wording')}
          />
        </div>
        {!collapsed.unclear ? (
          <div className="brief-section-body">
            {unclear.length === 0 ? (
              <p className="empty-hint">No unclear risk phrases flagged.</p>
            ) : (
              unclear.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  isActive={activeItemId === item.id}
                  onShowInMessage={onShowInMessage}
                  cardRef={(el) => {
                    if (el) cardRefs.current.set(item.id, el);
                    else cardRefs.current.delete(item.id);
                  }}
                  onUpdateItem={onUpdateItem}
                  onDeleteItem={onDeleteItem}
                />
              ))
            )}
          </div>
        ) : null}
      </div>

      {/* 3. Missing decisions */}
      <div className="brief-section">
        <div className="brief-section-header">
          <button
            type="button"
            className="collapse-toggle"
            aria-expanded={!collapsed.missing}
            onClick={() => toggleSection('missing')}
          >
            <span aria-hidden="true">{collapsed.missing ? '▸' : '▾'}</span> 3. Missing decisions (
            {missing.length})
          </button>
          <CopyButton
            label="Copy section"
            className="btn btn-ghost btn-sm"
            onCopy={() => onCopyText(formatMissingSectionText(missing), 'Missing decisions')}
          />
        </div>
        {!collapsed.missing ? (
          <div className="brief-section-body">
            {missing.length === 0 ? (
              <p className="empty-hint">All four essential decisions were stated in the request.</p>
            ) : (
              missing.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  isActive={activeItemId === item.id}
                  cardRef={(el) => {
                    if (el) cardRefs.current.set(item.id, el);
                    else cardRefs.current.delete(item.id);
                  }}
                  onUpdateItem={onUpdateItem}
                  onDeleteItem={onDeleteItem}
                />
              ))
            )}
          </div>
        ) : null}
      </div>

      {/* 4. Deliverables checklist */}
      <div className="brief-section">
        <div className="brief-section-header">
          <button
            type="button"
            className="collapse-toggle"
            aria-expanded={!collapsed.deliverables}
            onClick={() => toggleSection('deliverables')}
          >
            <span aria-hidden="true">{collapsed.deliverables ? '▸' : '▾'}</span> 4. Deliverables
            checklist ({brief.deliverables.length})
          </button>
          <CopyButton
            label="Copy section"
            className="btn btn-ghost btn-sm"
            onCopy={() =>
              onCopyText(
                formatDeliverablesSectionText(brief.deliverables),
                'Deliverables checklist',
              )
            }
          />
        </div>
        {!collapsed.deliverables ? (
          <div className="brief-section-body">
            {brief.deliverables.length === 0 ? (
              <p className="empty-hint">
                No deliverables found in the request yet. You can add one manually below.
              </p>
            ) : (
              <ul className="deliverables-list">
                {brief.deliverables.map((deliverable) => (
                  <li key={deliverable.id} className="deliverable-row">
                    <label className="sr-only" htmlFor={`deliv-${deliverable.id}`}>
                      Deliverable text
                    </label>
                    <input
                      id={`deliv-${deliverable.id}`}
                      type="text"
                      className="input-control"
                      value={deliverable.text}
                      onChange={(e) => onUpdateDeliverable(deliverable.id, e.target.value)}
                    />
                    {deliverable.tbc ? <span className="chip chip-unclear">TBC</span> : null}
                    {deliverable.manual ? <span className="meta-pill">added by you</span> : null}
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm"
                      onClick={() => onDeleteDeliverable(deliverable.id)}
                      aria-label={`Delete deliverable ${deliverable.text}`}
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form className="inline-add-form" onSubmit={handleAddDeliverableSubmit}>
              <label htmlFor="new-deliverable-input" className="sr-only">
                Add manual deliverable
              </label>
              <input
                id="new-deliverable-input"
                type="text"
                className="input-control"
                placeholder="Add manual deliverable (e.g. Logo files: TBC)"
                value={newDeliverableText}
                onChange={(e) => setNewDeliverableText(e.target.value)}
              />
              <button type="submit" className="btn btn-inspect-soft btn-sm">
                Add deliverable
              </button>
            </form>
          </div>
        ) : null}
      </div>

      {/* 5. Questions for the client */}
      <div className="brief-section">
        <div className="brief-section-header">
          <button
            type="button"
            className="collapse-toggle"
            aria-expanded={!collapsed.questions}
            onClick={() => toggleSection('questions')}
          >
            <span aria-hidden="true">{collapsed.questions ? '▸' : '▾'}</span> 5. Questions for the
            client ({questions.length})
          </button>
          <CopyButton
            label="Copy section"
            className="btn btn-ghost btn-sm"
            disabled={questions.length === 0}
            onCopy={() =>
              onCopyText(formatQuestionsSectionText(questions), 'Questions for the client')
            }
          />
        </div>
        {!collapsed.questions ? (
          <div className="brief-section-body">
            {questions.length === 0 ? (
              <p className="empty-hint">No questions pending.</p>
            ) : (
              <ol className="questions-list">
                {questions.map((item) => {
                  const statusMeta = getStatusMeta(item.status);
                  return (
                    <li
                      key={item.id}
                      className={`question-row${activeItemId === item.id ? ' item-card-active' : ''}`}
                    >
                      <div className="question-row-meta">
                        <div className="item-card-title-group">
                          <span className="chip chip-question">
                            <span aria-hidden="true">Q</span> QUESTION
                          </span>
                          <strong>{item.label}</strong>
                          <span className={statusMeta.chipClass}>
                            <span aria-hidden="true">{statusMeta.icon}</span> {statusMeta.label}
                          </span>
                          {item.manual ? <span className="meta-pill">added by you</span> : null}
                        </div>
                        {item.manual ? (
                          <div className="item-card-actions">
                            <label htmlFor={`manual-status-${item.id}`} className="sr-only">
                              Status for {item.label}
                            </label>
                            <select
                              id={`manual-status-${item.id}`}
                              className="select-control"
                              value={item.status}
                              onChange={(e) =>
                                onUpdateItem(item.id, { status: e.target.value as Status })
                              }
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="btn btn-danger-ghost btn-sm"
                              onClick={() => onDeleteItem(item.id)}
                              aria-label={`Delete question ${item.label}`}
                            >
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </div>
                      {item.manual ? (
                        <div className="item-field">
                          <label htmlFor={`manual-q-${item.id}`} className="sr-only">
                            Question text for {item.label}
                          </label>
                          <input
                            id={`manual-q-${item.id}`}
                            type="text"
                            className="input-control"
                            value={item.question ?? ''}
                            onChange={(e) => onUpdateItem(item.id, { question: e.target.value })}
                          />
                        </div>
                      ) : (
                        <p className="question-row-text">{item.question}</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            <form
              className="inline-add-form inline-add-question"
              onSubmit={handleAddQuestionSubmit}
            >
              <label htmlFor="new-question-label" className="sr-only">
                Question topic
              </label>
              <input
                id="new-question-label"
                type="text"
                className="input-control"
                placeholder="Topic (optional)"
                value={newQuestionLabel}
                onChange={(e) => setNewQuestionLabel(e.target.value)}
              />
              <label htmlFor="new-question-text" className="sr-only">
                Question text
              </label>
              <input
                id="new-question-text"
                type="text"
                className="input-control"
                placeholder="Question for the client…"
                value={newQuestionText}
                onChange={(e) => setNewQuestionText(e.target.value)}
              />
              <button type="submit" className="btn btn-inspect-soft btn-sm">
                Add question
              </button>
            </form>
          </div>
        ) : null}
      </div>
    </section>
  );
});
