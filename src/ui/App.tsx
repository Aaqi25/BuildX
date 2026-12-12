import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyze, DEFAULT_LEXICON, stableHash } from '../engine/analyze';
import { computePriority } from '../engine/rank';
import type { Brief, Item } from '../engine/types';
import { verifyBrief } from '../engine/verify';
import { createLocalStore, type StorageStatus } from '../storage/local';
import { BriefView } from './BriefView';
import { Highlighter } from './Highlighter';
import { PasteBox } from './PasteBox';
import { Toast } from './Toast';
import { Top5 } from './Top5';

async function writeClipboardText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
      document.body.removeChild(textarea);
      return copied || true;
    }
  } catch {
    return false;
  }

  return false;
}

export function App() {
  const store = useMemo(() => createLocalStore(), []);

  const [brief, setBrief] = useState<Brief | null>(() => {
    const loaded = store.load();
    const active = loaded.state.projects.find((p) => p.id === loaded.state.activeProjectId);
    return active && active.brief.raw.trim().length > 0 ? active.brief : null;
  });

  const [rawInput, setRawInput] = useState<string>(() => {
    const active = store.getActiveProject();
    return active?.brief.raw ?? '';
  });

  const [storageStatus, setStorageStatus] = useState<StorageStatus>(() => store.getStatus());
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [highlightFocusTick, setHighlightFocusTick] = useState(0);
  const [itemFocusTick, setItemFocusTick] = useState(0);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2000);
  }, []);

  const persistBrief = useCallback(
    (nextBrief: Brief) => {
      const verified = verifyBrief(nextBrief).brief;
      setBrief(verified);
      const activeProject = store.getActiveProject();
      const result = activeProject
        ? store.saveBrief(verified, activeProject.id)
        : store.createProject(verified.name ?? 'Client Brief', verified);
      setStorageStatus(result.status);
    },
    [store],
  );

  const handleInputChange = useCallback((nextValue: string) => {
    setRawInput(nextValue);
    if (nextValue.trim().length > 0) {
      setValidationMessage(null);
    }
  }, []);

  const handleGenerate = useCallback(() => {
    if (rawInput.trim().length === 0) {
      setValidationMessage('Please paste a client request before generating a brief.');
      return;
    }

    setValidationMessage(null);
    setActiveItemId(null);
    const activeProject = store.getActiveProject();
    const nextBrief = analyze(rawInput, DEFAULT_LEXICON, {
      briefId: activeProject?.id,
      name: activeProject?.name ?? 'Client Brief',
    });
    persistBrief(nextBrief);
  }, [persistBrief, rawInput, store]);

  const handleClear = useCallback(() => {
    setRawInput('');
    setValidationMessage(null);
    setBrief(null);
    setActiveItemId(null);
  }, []);

  const handleShowInMessage = useCallback((itemId: string) => {
    setActiveItemId(itemId);
    setHighlightFocusTick((t) => t + 1);
  }, []);

  const handleSelectHighlightItem = useCallback((itemId: string) => {
    setActiveItemId(itemId);
    setItemFocusTick((t) => t + 1);
  }, []);

  const handleUpdateItem = useCallback(
    (id: string, patch: Partial<Pick<Item, 'question' | 'reason' | 'label'>>) => {
      if (!brief) {
        return;
      }
      const now = new Date().toISOString();
      const nextItems = brief.items.map((item) => (item.id === id ? { ...item, ...patch } : item));
      persistBrief({
        ...brief,
        items: nextItems,
        updatedAt: now,
      });
    },
    [brief, persistBrief],
  );

  const handleDeleteItem = useCallback(
    (id: string) => {
      if (!brief) {
        return;
      }
      const now = new Date().toISOString();
      persistBrief({
        ...brief,
        items: brief.items.filter((item) => item.id !== id),
        deliverables: brief.deliverables.filter((deliv) => deliv.sourceItemId !== id),
        updatedAt: now,
      });
    },
    [brief, persistBrief],
  );

  const handleAddManualQuestion = useCallback(
    (label: string, question: string) => {
      if (!brief) {
        return;
      }
      const now = new Date().toISOString();
      const id = `manual-q-${stableHash(`${label}:${question}:${brief.items.length}:${now}`)}`;
      const manualItem: Item = {
        id,
        kind: 'missing',
        label,
        question,
        status: 'open',
        manual: true,
        priority: computePriority('manual', 0),
      };
      persistBrief({
        ...brief,
        items: [...brief.items, manualItem],
        updatedAt: now,
      });
    },
    [brief, persistBrief],
  );

  const handleUpdateDeliverable = useCallback(
    (id: string, text: string) => {
      if (!brief) {
        return;
      }
      const now = new Date().toISOString();
      persistBrief({
        ...brief,
        deliverables: brief.deliverables.map((d) => (d.id === id ? { ...d, text } : d)),
        updatedAt: now,
      });
    },
    [brief, persistBrief],
  );

  const handleDeleteDeliverable = useCallback(
    (id: string) => {
      if (!brief) {
        return;
      }
      const now = new Date().toISOString();
      persistBrief({
        ...brief,
        deliverables: brief.deliverables.filter((d) => d.id !== id),
        updatedAt: now,
      });
    },
    [brief, persistBrief],
  );

  const handleAddDeliverable = useCallback(
    (text: string) => {
      if (!brief) {
        return;
      }
      const now = new Date().toISOString();
      const id = `manual-deliv-${stableHash(`${text}:${brief.deliverables.length}:${now}`)}`;
      persistBrief({
        ...brief,
        deliverables: [
          ...brief.deliverables,
          {
            id,
            text,
            tbc: /\bTBC\b/i.test(text),
            manual: true,
          },
        ],
        updatedAt: now,
      });
    },
    [brief, persistBrief],
  );

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      const ok = await writeClipboardText(text);
      if (ok) {
        showToast(`Copied ${label}`);
      } else {
        showToast('Unable to copy to clipboard');
      }
    },
    [showToast],
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <h1 className="app-logo">QuoteTrail</h1>
          <span className="app-tagline">
            Turn vague client requests into verified draft briefs.
          </span>
        </div>
        <Toast message={toastMessage} />
      </header>

      {storageStatus.usingMemoryFallback && storageStatus.notice ? (
        <div className="storage-notice" role="status">
          {storageStatus.notice}
        </div>
      ) : null}

      <main className="main-container">
        <div className="workspace-grid">
          <div className="workspace-col">
            <PasteBox
              value={rawInput}
              onChange={handleInputChange}
              onGenerate={handleGenerate}
              onClear={handleClear}
              validationMessage={validationMessage}
            />
            {brief ? (
              <Highlighter
                raw={brief.raw}
                items={brief.items}
                activeItemId={activeItemId}
                focusRequestTick={highlightFocusTick}
                onSelectItem={handleSelectHighlightItem}
              />
            ) : null}
          </div>
          <div className="workspace-col">
            <BriefView
              brief={brief}
              activeItemId={activeItemId}
              itemFocusTick={itemFocusTick}
              onShowInMessage={handleShowInMessage}
              onUpdateItem={handleUpdateItem}
              onDeleteItem={handleDeleteItem}
              onAddManualQuestion={handleAddManualQuestion}
              onUpdateDeliverable={handleUpdateDeliverable}
              onDeleteDeliverable={handleDeleteDeliverable}
              onAddDeliverable={handleAddDeliverable}
              onCopyText={handleCopyText}
            />
            <Top5 brief={brief} onCopyText={handleCopyText} />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
