import type { Brief } from '../engine/types';
import { systemClock, type Clock } from '../clock';
import {
  CURRENT_SCHEMA_VERSION,
  createEmptyStoredState,
  migrateStoredState,
  parseAndMigrateStoredState,
  type ProjectRecord,
  type StoredState,
  type ThemePreference,
} from './migrate';

export const DEFAULT_STORAGE_KEY = 'quotetrail:workspace:v1';
export const STORAGE_FALLBACK_NOTICE =
  'Storage is unavailable or full; changes are saved in memory only.';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StorageStatus {
  available: boolean;
  usingMemoryFallback: boolean;
  notice: string | null;
}

export interface StoreResult {
  state: StoredState;
  status: StorageStatus;
}

export interface ProjectActionResult extends StoreResult {
  project: ProjectRecord | null;
}

export interface LocalProjectStore {
  load(): StoreResult;
  getState(): StoredState;
  getStatus(): StorageStatus;
  saveState(state: StoredState): StoreResult;
  listProjects(): ProjectRecord[];
  getActiveProject(): ProjectRecord | null;
  setActiveProject(projectId: string | null): StoreResult;
  createProject(name: string, brief?: Brief): ProjectActionResult;
  saveBrief(brief: Brief, projectId?: string): ProjectActionResult;
  renameProject(projectId: string, newName: string): ProjectActionResult;
  deleteProject(projectId: string): StoreResult;
  setTheme(theme: ThemePreference): StoreResult;
  clearAll(): StoreResult;
}

let fallbackIdCounter = 0;

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  fallbackIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackIdCounter}`;
}

function resolveBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function createEmptyBrief(id: string, name: string, now: string): Brief {
  return {
    id,
    name,
    raw: '',
    replyHistory: [],
    items: [],
    deliverables: [],
    snapshots: [],
    createdAt: now,
    updatedAt: now,
  };
}

export interface CreateLocalStoreOptions {
  storage?: StorageLike | null;
  storageKey?: string;
  clock?: Clock;
}

export function createLocalStore(options: CreateLocalStoreOptions = {}): LocalProjectStore {
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const clock = options.clock ?? systemClock;
  const hasExplicitStorage = 'storage' in options;
  let memoryState: StoredState = createEmptyStoredState();
  let status: StorageStatus = {
    available: true,
    usingMemoryFallback: false,
    notice: null,
  };

  function getStorage(): StorageLike | null {
    return hasExplicitStorage ? (options.storage ?? null) : resolveBrowserStorage();
  }

  function markFallback(): void {
    status = {
      available: false,
      usingMemoryFallback: true,
      notice: STORAGE_FALLBACK_NOTICE,
    };
  }

  function markHealthy(): void {
    status = {
      available: true,
      usingMemoryFallback: false,
      notice: null,
    };
  }

  function persist(nextState: StoredState): StoreResult {
    memoryState = nextState;
    const storage = getStorage();
    if (!storage) {
      markFallback();
      return { state: memoryState, status: { ...status } };
    }

    try {
      storage.setItem(storageKey, JSON.stringify(nextState));
      markHealthy();
    } catch {
      markFallback();
    }

    return { state: memoryState, status: { ...status } };
  }

  function load(): StoreResult {
    const storage = getStorage();
    if (!storage) {
      markFallback();
      return { state: memoryState, status: { ...status } };
    }

    let raw: string | null = null;
    try {
      raw = storage.getItem(storageKey);
      markHealthy();
    } catch {
      markFallback();
      return { state: memoryState, status: { ...status } };
    }

    if (raw === null) {
      memoryState = createEmptyStoredState();
      return { state: memoryState, status: { ...status } };
    }

    const parsed = parseAndMigrateStoredState(raw);
    memoryState = parsed.state;
    if (parsed.migrated) {
      return persist(memoryState);
    }

    return { state: memoryState, status: { ...status } };
  }

  function getState(): StoredState {
    return memoryState;
  }

  function getStatus(): StorageStatus {
    return { ...status };
  }

  function saveState(nextState: StoredState): StoreResult {
    const normalized = migrateStoredState(nextState).state;
    return persist(normalized);
  }

  function listProjects(): ProjectRecord[] {
    return memoryState.projects;
  }

  function getActiveProject(): ProjectRecord | null {
    if (!memoryState.activeProjectId) {
      return null;
    }
    return memoryState.projects.find((p) => p.id === memoryState.activeProjectId) ?? null;
  }

  function setActiveProject(projectId: string | null): StoreResult {
    const exists =
      projectId !== null && memoryState.projects.some((project) => project.id === projectId);
    const nextState: StoredState = {
      ...memoryState,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeProjectId: exists ? projectId : (memoryState.projects[0]?.id ?? null),
    };
    return persist(nextState);
  }

  function createProject(name: string, brief?: Brief): ProjectActionResult {
    const now = clock.nowIso();
    const id = brief?.id && brief.id.trim().length > 0 ? brief.id : generateId('proj');
    const trimmedName = name.trim().length > 0 ? name.trim() : 'Untitled Project';
    const nextBrief: Brief = brief
      ? {
          ...brief,
          id,
          name: trimmedName,
          updatedAt: brief.updatedAt || now,
          createdAt: brief.createdAt || now,
        }
      : createEmptyBrief(id, trimmedName, now);

    const project: ProjectRecord = {
      id,
      name: trimmedName,
      brief: nextBrief,
      createdAt: nextBrief.createdAt,
      updatedAt: nextBrief.updatedAt,
    };

    const existingIndex = memoryState.projects.findIndex((entry) => entry.id === id);
    const nextProjects =
      existingIndex >= 0
        ? memoryState.projects.map((entry, idx) => (idx === existingIndex ? project : entry))
        : [...memoryState.projects, project];

    const result = persist({
      ...memoryState,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeProjectId: project.id,
      projects: nextProjects,
    });

    return {
      ...result,
      project,
    };
  }

  function saveBrief(brief: Brief, projectId?: string): ProjectActionResult {
    const targetId = projectId ?? memoryState.activeProjectId ?? brief.id;
    const now = clock.nowIso();
    const existing = memoryState.projects.find((p) => p.id === targetId);

    if (!existing) {
      const name = brief.name?.trim() || 'Untitled Project';
      return createProject(name, { ...brief, id: targetId || brief.id });
    }

    const updatedName = brief.name?.trim() || existing.name;
    const updatedBrief: Brief = {
      ...brief,
      id: existing.id,
      name: updatedName,
      updatedAt: now,
    };
    const updatedProject: ProjectRecord = {
      ...existing,
      name: updatedName,
      brief: updatedBrief,
      updatedAt: now,
    };

    const nextProjects = memoryState.projects.map((p) =>
      p.id === existing.id ? updatedProject : p,
    );

    const result = persist({
      ...memoryState,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeProjectId: existing.id,
      projects: nextProjects,
    });

    return {
      ...result,
      project: updatedProject,
    };
  }

  function renameProject(projectId: string, newName: string): ProjectActionResult {
    const trimmed = newName.trim();
    const existing = memoryState.projects.find((p) => p.id === projectId) ?? null;
    if (!existing || trimmed.length === 0) {
      return {
        state: memoryState,
        status: { ...status },
        project: existing,
      };
    }

    const now = clock.nowIso();
    const updatedProject: ProjectRecord = {
      ...existing,
      name: trimmed,
      brief: {
        ...existing.brief,
        name: trimmed,
        updatedAt: now,
      },
      updatedAt: now,
    };

    const nextProjects = memoryState.projects.map((p) => (p.id === projectId ? updatedProject : p));

    const result = persist({
      ...memoryState,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      projects: nextProjects,
    });

    return {
      ...result,
      project: updatedProject,
    };
  }

  function deleteProject(projectId: string): StoreResult {
    const nextProjects = memoryState.projects.filter((p) => p.id !== projectId);
    const nextActiveId =
      memoryState.activeProjectId === projectId
        ? (nextProjects[0]?.id ?? null)
        : memoryState.activeProjectId;

    return persist({
      ...memoryState,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeProjectId: nextActiveId,
      projects: nextProjects,
    });
  }

  function setTheme(theme: ThemePreference): StoreResult {
    return persist({
      ...memoryState,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      theme,
    });
  }

  function clearAll(): StoreResult {
    memoryState = createEmptyStoredState();
    const storage = getStorage();
    if (!storage) {
      markFallback();
      return { state: memoryState, status: { ...status } };
    }

    try {
      storage.removeItem(storageKey);
      markHealthy();
    } catch {
      markFallback();
    }

    return { state: memoryState, status: { ...status } };
  }

  return {
    load,
    getState,
    getStatus,
    saveState,
    listProjects,
    getActiveProject,
    setActiveProject,
    createProject,
    saveBrief,
    renameProject,
    deleteProject,
    setTheme,
    clearAll,
  };
}
