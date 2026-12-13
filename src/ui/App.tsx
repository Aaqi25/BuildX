import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { enhanceWithFallback } from '../ai/enhancer';
import { createAiProvider, resolveAiProxyUrl, type FetchLike } from '../ai/providers';
import { systemClock, type Clock } from '../clock';
import { analyze, mergeReanalysis, stableHash } from '../engine/analyze';
import { loadLexicon } from '../engine/lexicon';
import { parseMessages } from '../engine/parse';
import { computePriority } from '../engine/rank';
import { formatTop5 } from '../engine/top5';
import type { Brief, Item, Role, Status } from '../engine/types';
import { verifyBrief } from '../engine/verify';
import { importProjectFromJson } from '../storage/export';
import { createLocalStore, type StorageStatus } from '../storage/local';
import type { ProjectRecord } from '../storage/migrate';
import { BriefView } from './BriefView';
import { Highlighter } from './Highlighter';
import { LexiconSettings } from './LexiconSettings';
import { MessageThread } from './MessageThread';
import { DEFAULT_AI_CONTROLS_STATE, PasteBox, type AiControlsState } from './PasteBox';
import { ProjectList } from './ProjectList';
import { ReplyCheck } from './ReplyCheck';
import { ScopeGuard } from './ScopeGuard';
import { Snapshot } from './Snapshot';
import { SpeakerMap } from './SpeakerMap';
import { Templates } from './Templates';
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
      const copied =
        typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
      document.body.removeChild(textarea);
      return copied || true;
    }
  } catch {
    return false;
  }

  return false;
}

export interface AppProps {
  aiFetchImpl?: FetchLike;
  clock?: Clock;
}

function defaultSpeakerRoles(
  messages: ReturnType<typeof parseMessages>['messages'],
): Record<string, Role> {
  const speakers = Array.from(
    new Set(messages.map((message) => message.speaker).filter((name) => name.length > 0)),
  );
  const roles: Record<string, Role> = {};
  speakers.forEach((speaker, index) => {
    roles[speaker] = index === 0 ? 'client' : 'me';
  });
  return roles;
}

export function App({ aiFetchImpl, clock = systemClock }: AppProps = {}) {
  const store = useMemo(() => createLocalStore({ clock }), [clock]);

  const initialLoad = useMemo(() => store.load(), [store]);
  const [projects, setProjects] = useState<ProjectRecord[]>(() => initialLoad.state.projects);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    () => initialLoad.state.activeProjectId,
  );

  const [brief, setBrief] = useState<Brief | null>(() => {
    const active = initialLoad.state.projects.find(
      (p) => p.id === initialLoad.state.activeProjectId,
    );
    return active && active.brief.raw.trim().length > 0 ? active.brief : null;
  });

  const [rawInput, setRawInput] = useState<string>(() => {
    const active = initialLoad.state.projects.find(
      (p) => p.id === initialLoad.state.activeProjectId,
    );
    return active?.brief.raw ?? '';
  });

  const [storageStatus, setStorageStatus] = useState<StorageStatus>(() => initialLoad.status);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [highlightFocusTick, setHighlightFocusTick] = useState(0);
  const [itemFocusTick, setItemFocusTick] = useState(0);
  const [leftTab, setLeftTab] = useState<'request' | 'reply' | 'later'>('request');
  const [rightTab, setRightTab] = useState<'brief' | 'messages' | 'snapshot' | 'lexicon'>('brief');
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [aiState, setAiState] = useState<AiControlsState>(DEFAULT_AI_CONTROLS_STATE);
  const [speakerRoles, setSpeakerRoles] = useState<Record<string, Role>>({});

  const toastTimerRef = useRef<number | null>(null);
  const aiToggleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!projectsOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProjectsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [projectsOpen]);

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

  const syncFromStore = useCallback(
    (result: {
      state: { projects: ProjectRecord[]; activeProjectId: string | null };
      status: StorageStatus;
    }) => {
      setProjects(result.state.projects);
      setActiveProjectId(result.state.activeProjectId);
      setStorageStatus(result.status);
    },
    [],
  );

  const persistBrief = useCallback(
    (nextBrief: Brief) => {
      const verified = verifyBrief(nextBrief).brief;
      setBrief(verified);
      const activeProject = store.getActiveProject();
      const result = activeProject
        ? store.saveBrief(verified, activeProject.id)
        : store.createProject(verified.name ?? 'Client Brief', verified);
      syncFromStore(result);
    },
    [store, syncFromStore],
  );

  const handleInputChange = useCallback((nextValue: string) => {
    setRawInput(nextValue);
    if (nextValue.trim().length > 0) {
      setValidationMessage(null);
    }
  }, []);

  const handleAiStateChange = useCallback((patch: Partial<AiControlsState>) => {
    setAiState((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleGenerate = useCallback(() => {
    if (rawInput.trim().length === 0) {
      setValidationMessage('Please paste a client request before generating a brief.');
      return;
    }

    setValidationMessage(null);
    setActiveItemId(null);
    const activeProject = store.getActiveProject();
    const activeBrief = activeProject?.brief;
    const parsed = parseMessages(rawInput);
    const roles = parsed.format === 'plain' ? {} : defaultSpeakerRoles(parsed.messages);
    const lexicon = loadLexicon(
      activeBrief?.enabledPackIds ?? ['core-web'],
      activeBrief?.customWords ?? [],
    );
    const baseBrief = analyze(rawInput, lexicon, {
      briefId: activeProject?.id,
      name: activeProject?.name ?? 'Client Brief',
      now: clock.nowIso(),
      speakerRoles: roles,
      messages: parsed,
      enabledPackIds: activeBrief?.enabledPackIds ?? ['core-web'],
      customWords: activeBrief?.customWords ?? [],
      useChoiceQuestions: activeBrief?.useChoiceQuestions ?? true,
    });
    setSpeakerRoles(roles);
    persistBrief(baseBrief);

    if (aiState.enabled) {
      if (!aiState.consentAccepted) {
        setAiState((prev) => ({
          ...prev,
          notice:
            'Accept the privacy notice above to enable AI enhancement; showing rule-based result.',
        }));
        return;
      }
      if (aiState.apiKey.trim().length === 0) {
        setAiState((prev) => ({
          ...prev,
          notice: 'Enter an API key to run AI enhancement; showing rule-based result.',
        }));
        return;
      }

      const provider = createAiProvider(
        {
          kind: aiState.providerKind,
          apiKey: aiState.apiKey,
          endpoint: aiState.endpoint,
          model: aiState.model,
          proxyUrl: aiFetchImpl ? undefined : resolveAiProxyUrl(),
        },
        aiFetchImpl,
      );

      setAiState((prev) => ({ ...prev, busy: true, notice: null }));
      void enhanceWithFallback(rawInput, baseBrief, provider, verifyBrief)
        .then((res) => {
          if (res.usedAi) {
            persistBrief(res.brief);
            setAiState((prev) => ({
              ...prev,
              busy: false,
              notice: 'AI enhancement applied and verified.',
            }));
          } else {
            setAiState((prev) => ({
              ...prev,
              busy: false,
              notice: res.notice ?? 'AI result rejected; using rule-based result',
            }));
          }
        })
        .catch(() => {
          setAiState((prev) => ({
            ...prev,
            busy: false,
            notice: 'AI result rejected; using rule-based result',
          }));
        });
    }
  }, [aiFetchImpl, aiState, clock, persistBrief, rawInput, store]);

  const handleSpeakerRoleChange = useCallback((speaker: string, role: Role) => {
    setSpeakerRoles((prev) => ({ ...prev, [speaker]: role }));
  }, []);

  const handleApplySpeakerRoles = useCallback(() => {
    if (!brief) return;
    const lexicon = loadLexicon(brief.enabledPackIds ?? ['core-web'], brief.customWords ?? []);
    const next = analyze(brief.raw, lexicon, {
      briefId: brief.id,
      name: brief.name,
      now: clock.nowIso(),
      speakerRoles,
      enabledPackIds: brief.enabledPackIds,
      customWords: brief.customWords,
      useChoiceQuestions: brief.useChoiceQuestions,
    });
    persistBrief(mergeReanalysis(brief, next));
    setActiveItemId(null);
  }, [brief, clock, persistBrief, speakerRoles]);

  const handleApplyLexicon = useCallback(
    (packIds: string[], customWords: NonNullable<Brief['customWords']>) => {
      if (!brief) return;
      const lexicon = loadLexicon(packIds, customWords);
      const next = analyze(brief.raw, lexicon, {
        briefId: brief.id,
        name: brief.name,
        now: clock.nowIso(),
        speakerRoles,
        enabledPackIds: packIds,
        customWords,
        useChoiceQuestions: brief.useChoiceQuestions,
      });
      persistBrief(mergeReanalysis(brief, next));
      setActiveItemId(null);
      showToast('Word packs updated');
    },
    [brief, clock, persistBrief, showToast, speakerRoles],
  );

  const handleClear = useCallback(() => {
    setRawInput('');
    setValidationMessage(null);
    setBrief(null);
    setActiveItemId(null);
    setSpeakerRoles({});
  }, []);

  const handleShowInMessage = useCallback((itemId: string) => {
    setLeftTab('request');
    setActiveItemId(itemId);
    setHighlightFocusTick((t) => t + 1);
  }, []);

  const handleSelectHighlightItem = useCallback((itemId: string) => {
    setRightTab('brief');
    setActiveItemId(itemId);
    setItemFocusTick((t) => t + 1);
  }, []);

  const handleUpdateItem = useCallback(
    (id: string, patch: Partial<Pick<Item, 'question' | 'reason' | 'label' | 'status'>>) => {
      if (!brief) {
        return;
      }
      const now = clock.nowIso();
      const nextItems = brief.items.map((item) => (item.id === id ? { ...item, ...patch } : item));
      persistBrief({
        ...brief,
        items: nextItems,
        updatedAt: now,
      });
    },
    [brief, clock, persistBrief],
  );

  const handleOverrideStatus = useCallback(
    (
      itemId: string,
      status: Status,
      matchedAnswer?: { text: string; span: [number, number]; replyIndex?: number },
    ) => {
      if (!brief) {
        return;
      }
      const now = clock.nowIso();
      const nextItems = brief.items.map((item) => {
        if (item.id !== itemId) return item;
        if (status === 'settled' && matchedAnswer && !item.answer) {
          return { ...item, status, answer: matchedAnswer };
        }
        return { ...item, status };
      });
      persistBrief({
        ...brief,
        items: nextItems,
        updatedAt: now,
      });
    },
    [brief, clock, persistBrief],
  );

  const handleDeleteItem = useCallback(
    (id: string) => {
      if (!brief) {
        return;
      }
      const now = clock.nowIso();
      persistBrief({
        ...brief,
        items: brief.items.filter((item) => item.id !== id),
        deliverables: brief.deliverables.filter((deliv) => deliv.sourceItemId !== id),
        updatedAt: now,
      });
    },
    [brief, clock, persistBrief],
  );

  const handleAddManualQuestion = useCallback(
    (label: string, question: string) => {
      if (!brief) {
        return;
      }
      const now = clock.nowIso();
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
    [brief, clock, persistBrief],
  );

  const handleUpdateDeliverable = useCallback(
    (id: string, text: string) => {
      if (!brief) {
        return;
      }
      const now = clock.nowIso();
      persistBrief({
        ...brief,
        deliverables: brief.deliverables.map((d) => (d.id === id ? { ...d, text } : d)),
        updatedAt: now,
      });
    },
    [brief, clock, persistBrief],
  );

  const handleDeleteDeliverable = useCallback(
    (id: string) => {
      if (!brief) {
        return;
      }
      const now = clock.nowIso();
      persistBrief({
        ...brief,
        deliverables: brief.deliverables.filter((d) => d.id !== id),
        updatedAt: now,
      });
    },
    [brief, clock, persistBrief],
  );

  const handleAddDeliverable = useCallback(
    (text: string) => {
      if (!brief) {
        return;
      }
      const now = clock.nowIso();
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
    [brief, clock, persistBrief],
  );

  const handleSaveSnapshot = useCallback(
    (updatedBrief: Brief, version: number) => {
      persistBrief(updatedBrief);
      showToast(`Saved snapshot v${version}`);
    },
    [persistBrief, showToast],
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

  const handleCreateProject = useCallback(
    (name: string) => {
      const res = store.createProject(name);
      syncFromStore(res);
      setBrief(null);
      setRawInput('');
      setActiveItemId(null);
      setSpeakerRoles({});
      showToast(`Created project ${name}`);
    },
    [showToast, store, syncFromStore],
  );

  const handleSelectProject = useCallback(
    (projectId: string) => {
      const res = store.setActiveProject(projectId);
      syncFromStore(res);
      const selected = res.state.projects.find((p) => p.id === projectId);
      setRawInput(selected?.brief.raw ?? '');
      setBrief(selected && selected.brief.raw.trim().length > 0 ? selected.brief : null);
      setActiveItemId(null);
      setSpeakerRoles(selected?.brief.speakerRoles ?? {});
      setValidationMessage(null);
    },
    [store, syncFromStore],
  );

  const handleRenameProject = useCallback(
    (projectId: string, newName: string) => {
      const res = store.renameProject(projectId, newName);
      syncFromStore(res);
      if (res.project && res.project.id === activeProjectId && brief) {
        setBrief({ ...brief, name: res.project.name });
      }
      showToast(`Renamed project to ${newName}`);
    },
    [activeProjectId, brief, showToast, store, syncFromStore],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      const res = store.deleteProject(projectId);
      syncFromStore(res);
      const nextActive = res.state.projects.find((p) => p.id === res.state.activeProjectId);
      setRawInput(nextActive?.brief.raw ?? '');
      setBrief(nextActive && nextActive.brief.raw.trim().length > 0 ? nextActive.brief : null);
      setActiveItemId(null);
      setSpeakerRoles(nextActive?.brief.speakerRoles ?? {});
      showToast('Deleted project');
    },
    [showToast, store, syncFromStore],
  );

  const handleImportProjectJson = useCallback(
    (jsonText: string) => {
      const result = importProjectFromJson(jsonText, { verifyFn: verifyBrief });
      if (!result.ok) {
        showToast(result.error);
        return;
      }
      const created = store.createProject(result.project.name, result.project.brief);
      syncFromStore(created);
      const importedBrief = created.project?.brief ?? result.project.brief;
      setRawInput(importedBrief.raw);
      setBrief(importedBrief.raw.trim().length > 0 ? importedBrief : null);
      setActiveItemId(null);
      setSpeakerRoles(importedBrief.speakerRoles ?? {});
      showToast(
        result.warnings.length > 0
          ? `Imported ${result.project.name} (${result.warnings[0]})`
          : `Imported ${result.project.name}`,
      );
    },
    [showToast, store, syncFromStore],
  );

  const handleClearAll = useCallback(() => {
    const res = store.clearAll();
    syncFromStore(res);
    setRawInput('');
    setBrief(null);
    setActiveItemId(null);
    setValidationMessage(null);
    setSpeakerRoles({});
    showToast('Cleared all local data');
  }, [showToast, store, syncFromStore]);

  const briefBadgeCount = brief ? brief.items.length : 0;
  const messagesBadgeCount = brief ? formatTop5(brief).items.length : 0;
  const snapshotCount = brief ? brief.snapshots.length : 0;
  const lexiconPackCount = brief ? (brief.enabledPackIds ?? ['core-web']).length : 0;

  return (
    <>
      <div className="ambient-bg" aria-hidden="true">
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
        <div className="ambient-orb ambient-orb-3" />
        <div className="ambient-beam" />
      </div>
      <div className="app-shell">
        <div className="top-chrome">
          <header className="app-header">
            <div className="app-header-inner">
              <div className="app-brand">
                <h1 className="app-logo">QuoteTrail</h1>
              </div>

              <div className="header-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-expanded={projectsOpen}
                  onClick={() => setProjectsOpen((prev) => !prev)}
                >
                  <svg
                    aria-hidden="true"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  </svg>
                  Projects ({projects.length})
                </button>
              </div>
            </div>
          </header>

        {storageStatus.usingMemoryFallback && storageStatus.notice ? (
          <div className="storage-notice" role="status">
            {storageStatus.notice}
          </div>
        ) : null}
      </div>

      {projectsOpen ? (
        <div
          className="drawer-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setProjectsOpen(false);
            }
          }}
        >
          <div
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="projects-heading"
          >
            <ProjectList
              projects={projects}
              activeProjectId={activeProjectId}
              currentBrief={brief}
              onCreateProject={handleCreateProject}
              onSelectProject={handleSelectProject}
              onRenameProject={handleRenameProject}
              onDeleteProject={handleDeleteProject}
              onImportProjectJson={handleImportProjectJson}
              onClearAll={handleClearAll}
              onNotify={showToast}
              onClose={() => setProjectsOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <main className="main-container">
        <div className="workspace-grid">
          <div className="workspace-col">
            <div className="tabs-bar" role="tablist" aria-label="Client message views">
              <button
                type="button"
                role="tab"
                id="tab-request"
                aria-selected={leftTab === 'request'}
                aria-controls="panel-request"
                className={`tab-btn${leftTab === 'request' ? ' tab-btn-active' : ''}`}
                onClick={() => setLeftTab('request')}
              >
                Request
              </button>
              <button
                type="button"
                role="tab"
                id="tab-reply"
                aria-selected={leftTab === 'reply'}
                aria-controls="panel-reply"
                className={`tab-btn${leftTab === 'reply' ? ' tab-btn-active' : ''}`}
                onClick={() => setLeftTab('reply')}
              >
                Reply
              </button>
              <button
                type="button"
                role="tab"
                id="tab-later"
                aria-selected={leftTab === 'later'}
                aria-controls="panel-later"
                className={`tab-btn${leftTab === 'later' ? ' tab-btn-active' : ''}`}
                onClick={() => setLeftTab('later')}
              >
                Later request
              </button>
            </div>

            {leftTab === 'request' ? (
              <div
                id="panel-request"
                role="tabpanel"
                aria-labelledby="tab-request"
                className="tab-panel"
              >
                <PasteBox
                  value={rawInput}
                  onChange={handleInputChange}
                  onGenerate={handleGenerate}
                  onClear={handleClear}
                  validationMessage={validationMessage}
                  aiState={aiState}
                  onAiStateChange={handleAiStateChange}
                  aiToggleRef={aiToggleRef}
                />
                {brief && brief.format && brief.format !== 'plain' && brief.messages ? (
                  <>
                    <MessageThread
                      raw={brief.raw}
                      messages={brief.messages}
                      items={brief.items}
                      activeItemId={activeItemId}
                      onSelectItem={handleSelectHighlightItem}
                    />
                    <SpeakerMap
                      messages={brief.messages}
                      roles={speakerRoles}
                      onChange={handleSpeakerRoleChange}
                      onApply={handleApplySpeakerRoles}
                      dirty={
                        JSON.stringify(speakerRoles) !== JSON.stringify(brief.speakerRoles ?? {})
                      }
                    />
                  </>
                ) : brief ? (
                  <Highlighter
                    raw={brief.raw}
                    items={brief.items}
                    activeItemId={activeItemId}
                    focusRequestTick={highlightFocusTick}
                    onSelectItem={handleSelectHighlightItem}
                  />
                ) : null}
              </div>
            ) : leftTab === 'reply' ? (
              <div
                id="panel-reply"
                role="tabpanel"
                aria-labelledby="tab-reply"
                className="tab-panel"
              >
                <ReplyCheck
                  key={brief ? `${brief.id}:${brief.raw}` : 'none'}
                  brief={brief}
                  onApplyReply={persistBrief}
                  onOverrideStatus={handleOverrideStatus}
                />
              </div>
            ) : (
              <div
                id="panel-later"
                role="tabpanel"
                aria-labelledby="tab-later"
                className="tab-panel"
              >
                <ScopeGuard
                  key={brief ? `${brief.id}:${brief.raw}` : 'none'}
                  brief={brief}
                  onCopyText={handleCopyText}
                />
              </div>
            )}
          </div>

          <div className="workspace-col">
            <div className="tabs-bar" role="tablist" aria-label="Brief workspace views">
              <button
                type="button"
                role="tab"
                id="rtab-brief"
                aria-selected={rightTab === 'brief'}
                aria-controls="rpanel-brief"
                className={`tab-btn${rightTab === 'brief' ? ' tab-btn-active' : ''}`}
                onClick={() => setRightTab('brief')}
              >
                <span>Brief</span>
                {brief ? <span className="tab-badge">{briefBadgeCount}</span> : null}
              </button>
              <button
                type="button"
                role="tab"
                id="rtab-messages"
                aria-selected={rightTab === 'messages'}
                aria-controls="rpanel-messages"
                className={`tab-btn${rightTab === 'messages' ? ' tab-btn-active' : ''}`}
                onClick={() => setRightTab('messages')}
              >
                <span>Messages</span>
                {brief ? <span className="tab-badge">{messagesBadgeCount}</span> : null}
              </button>
              <button
                type="button"
                role="tab"
                id="rtab-snapshot"
                aria-selected={rightTab === 'snapshot'}
                aria-controls="rpanel-snapshot"
                className={`tab-btn${rightTab === 'snapshot' ? ' tab-btn-active' : ''}`}
                onClick={() => setRightTab('snapshot')}
              >
                <span>Snapshot</span>
                {brief && snapshotCount > 0 ? (
                  <span className="tab-badge">v{snapshotCount}</span>
                ) : null}
              </button>
              <button
                type="button"
                role="tab"
                id="rtab-lexicon"
                aria-selected={rightTab === 'lexicon'}
                aria-controls="rpanel-lexicon"
                className={`tab-btn${rightTab === 'lexicon' ? ' tab-btn-active' : ''}`}
                onClick={() => setRightTab('lexicon')}
              >
                <span>Lexicon</span>
                {brief ? <span className="tab-badge">{lexiconPackCount}</span> : null}
              </button>
            </div>

            {rightTab === 'brief' ? (
              <div
                id="rpanel-brief"
                role="tabpanel"
                aria-labelledby="rtab-brief"
                className="tab-panel"
              >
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
              </div>
            ) : rightTab === 'messages' ? (
              <div
                id="rpanel-messages"
                role="tabpanel"
                aria-labelledby="rtab-messages"
                className="tab-panel"
              >
                <Top5 brief={brief} onCopyText={handleCopyText} />
                <Templates brief={brief} onCopyText={handleCopyText} />
              </div>
            ) : rightTab === 'snapshot' ? (
              <div
                id="rpanel-snapshot"
                role="tabpanel"
                aria-labelledby="rtab-snapshot"
                className="tab-panel"
              >
                <Snapshot
                  brief={brief}
                  onSaveSnapshot={handleSaveSnapshot}
                  onConfirmSnapshot={persistBrief}
                  onCopyText={handleCopyText}
                  onNotify={showToast}
                />
              </div>
            ) : (
              <div
                id="rpanel-lexicon"
                role="tabpanel"
                aria-labelledby="rtab-lexicon"
                className="tab-panel"
              >
                {brief ? (
                  <LexiconSettings
                    key={`${brief.id}:${(brief.enabledPackIds ?? []).join(',')}:${(
                      brief.customWords ?? []
                    )
                      .map((word) => word.id)
                      .join(',')}`}
                    enabledPackIds={brief.enabledPackIds ?? ['core-web']}
                    customWords={brief.customWords ?? []}
                    onApply={handleApplyLexicon}
                  />
                ) : (
                  <section className="panel" aria-labelledby="lexicon-empty-heading">
                    <h2 id="lexicon-empty-heading" className="panel-title">
                      Word packs and custom words
                    </h2>
                    <p className="empty-hint">
                      Generate a brief first to configure domain word packs and custom risk phrases.
                    </p>
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

        <footer className="app-footer">
          <div className="app-footer-inner">
            <span>Processed locally in your browser</span>
            <span aria-hidden="true">·</span>
            <span>Every brief item links to exact client words</span>
            <span aria-hidden="true">·</span>
            <span>No fabricated scope or pricing</span>
          </div>
        </footer>

        <Toast message={toastMessage} />
      </div>
    </>
  );
}

export default App;
