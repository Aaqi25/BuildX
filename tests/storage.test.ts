import { describe, expect, it } from 'vitest';
import type { Brief } from '../src/engine/types';
import {
  exportBriefToMarkdown,
  exportBriefToText,
  exportProjectToJson,
  importProjectFromJson,
} from '../src/storage/export';
import {
  createLocalStore,
  DEFAULT_STORAGE_KEY,
  STORAGE_FALLBACK_NOTICE,
  type StorageLike,
} from '../src/storage/local';
import {
  CURRENT_SCHEMA_VERSION,
  migrateStoredState,
  parseAndMigrateStoredState,
} from '../src/storage/migrate';

function makeSampleBrief(overrides: Partial<Brief> = {}): Brief {
  const raw = 'Build a modern website quickly.';
  return {
    id: 'brief-1',
    name: 'Bakery Site',
    raw,
    replyHistory: [{ at: '2026-12-12T10:00:00Z', text: 'Home, about, contact' }],
    items: [
      {
        id: 'item-website',
        kind: 'confirmed',
        label: 'website',
        quote: 'website',
        span: [15, 22],
        status: 'settled',
        priority: 0,
      },
      {
        id: 'item-modern',
        kind: 'unclear',
        label: 'modern',
        quote: 'modern',
        span: [8, 14],
        reason: 'A style word with no visual definition',
        readings: ['Clean, minimal template look', 'Custom designed look with brand styling'],
        question: 'Can you share 2 or 3 sites you like, and what you like about them?',
        status: 'open',
        priority: 63,
      },
      {
        id: 'item-deadline',
        kind: 'missing',
        label: 'Deadline',
        question: 'What is the date you need this delivered, and is it fixed?',
        answerType: 'date',
        status: 'open',
        priority: 105,
      },
    ],
    deliverables: [
      { id: 'del-1', text: 'website', tbc: false, sourceItemId: 'item-website' },
      { id: 'del-2', text: 'Pages', tbc: true, sourceItemId: 'item-website' },
    ],
    snapshots: [
      {
        version: 1,
        at: '2026-12-12T10:05:00Z',
        text: 'Confirmed:\n- "website"\n\nReply YES if this matches.',
      },
    ],
    createdAt: '2026-12-12T10:00:00Z',
    updatedAt: '2026-12-12T10:05:00Z',
    ...overrides,
  };
}

function createMemoryMockStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

describe('storage/migrate', () => {
  it('returns an empty schemaVersion 2 state for empty or null input', () => {
    expect(migrateStoredState(null).state).toEqual({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeProjectId: null,
      projects: [],
    });

    const emptyObj = migrateStoredState({});
    expect(emptyObj.state.schemaVersion).toBe(2);
    expect(emptyObj.state.projects).toEqual([]);
    expect(emptyObj.migrated).toBe(true);
  });

  it('migrates legacy unversioned single-brief and briefs-array shapes', () => {
    const sample = makeSampleBrief();
    const singleResult = migrateStoredState(sample);
    expect(singleResult.migrated).toBe(true);
    expect(singleResult.state.schemaVersion).toBe(2);
    expect(singleResult.state.projects).toHaveLength(1);
    expect(singleResult.state.activeProjectId).toBe(sample.id);

    const briefsResult = migrateStoredState({ briefs: [sample] });
    expect(briefsResult.migrated).toBe(true);
    expect(briefsResult.state.projects[0]?.name).toBe('Bakery Site');
  });

  it('handles malformed JSON and future schemaVersion safely', () => {
    const malformed = parseAndMigrateStoredState('{bad json');
    expect(malformed.valid).toBe(false);
    expect(malformed.state.schemaVersion).toBe(2);
    expect(malformed.state.projects).toEqual([]);

    const future = migrateStoredState({ schemaVersion: 99, projects: [] });
    expect(future.state.projects).toEqual([]);
    expect(future.warnings[0]).toContain('Unsupported schemaVersion');
  });
});

describe('storage/local', () => {
  it('supports create, saveBrief, rename, switch active, delete, and clearAll', () => {
    const mockStorage = createMemoryMockStorage();
    const store = createLocalStore({ storage: mockStorage });

    expect(store.load().state.projects).toEqual([]);
    expect(store.getStatus().usingMemoryFallback).toBe(false);

    const created1 = store.createProject('Client A');
    const created2 = store.createProject(
      'Client B',
      makeSampleBrief({ id: 'b2', name: 'Client B' }),
    );
    expect(store.listProjects()).toHaveLength(2);
    expect(store.getActiveProject()?.id).toBe(created2.project?.id);

    store.renameProject(created1.project!.id, 'Client A Renamed');
    expect(store.listProjects().find((p) => p.id === created1.project!.id)?.name).toBe(
      'Client A Renamed',
    );

    const updatedBrief = makeSampleBrief({ id: created1.project!.id, name: 'Client A Renamed' });
    store.saveBrief(updatedBrief, created1.project!.id);
    expect(mockStorage.data.has(DEFAULT_STORAGE_KEY)).toBe(true);

    // Reload from same storage verifies persistence
    const reloadedStore = createLocalStore({ storage: mockStorage });
    const loaded = reloadedStore.load();
    expect(loaded.state.projects).toHaveLength(2);
    expect(loaded.state.activeProjectId).toBe(created1.project!.id);

    reloadedStore.deleteProject(created1.project!.id);
    expect(reloadedStore.listProjects()).toHaveLength(1);
    expect(reloadedStore.getActiveProject()?.id).toBe(created2.project!.id);

    reloadedStore.clearAll();
    expect(reloadedStore.listProjects()).toEqual([]);
    expect(mockStorage.data.has(DEFAULT_STORAGE_KEY)).toBe(false);
  });

  it('falls back to in-memory mode with notice when localStorage is unavailable or full (I8)', () => {
    const unavailableStore = createLocalStore({ storage: null });
    const loadResult = unavailableStore.load();
    expect(loadResult.status.available).toBe(false);
    expect(loadResult.status.usingMemoryFallback).toBe(true);
    expect(loadResult.status.notice).toBe(STORAGE_FALLBACK_NOTICE);

    const created = unavailableStore.createProject('Offline Project');
    expect(created.project?.name).toBe('Offline Project');
    expect(unavailableStore.listProjects()).toHaveLength(1);

    const quotaStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    const fullStore = createLocalStore({ storage: quotaStorage });
    const saveRes = fullStore.createProject('Big Project', makeSampleBrief());
    expect(saveRes.status.usingMemoryFallback).toBe(true);
    expect(saveRes.status.notice).toBe(STORAGE_FALLBACK_NOTICE);
    expect(fullStore.getActiveProject()?.brief.raw).toBe('Build a modern website quickly.');
  });
});

describe('storage/export', () => {
  it('exports brief to .txt and .md preserving Section 4 structure and I1-I4 labels', () => {
    const brief = makeSampleBrief();
    const txt = exportBriefToText(brief);
    const md = exportBriefToMarkdown(brief);

    for (const output of [txt, md]) {
      expect(output).toContain('CONFIRMED');
      expect(output).toContain('UNCLEAR');
      expect(output).toContain('MISSING');
      expect(output).toContain('QUESTION');
      expect(output).toContain('Possible readings (not facts)');
      expect(output).toContain('TBC');
      expect(output).toContain('Reply YES if this matches.');
      expect(output).toContain('"website"');
    }
  });

  it('exports and imports project JSON while enforcing validation and I1 quote integrity', () => {
    const brief = makeSampleBrief();
    const json = exportProjectToJson(brief);
    const imported = importProjectFromJson(json);

    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.project.name).toBe('Bakery Site');
      expect(imported.project.brief.items).toHaveLength(3);
      expect(imported.warnings).toEqual([]);
    }

    const badJson = importProjectFromJson('{not valid json');
    expect(badJson.ok).toBe(false);

    // Tampered quote in exported JSON must be stripped on import (I1)
    const tamperedPayload = JSON.parse(json) as {
      schemaVersion: number;
      exportedAt: string;
      project: { brief: Brief };
    };
    tamperedPayload.project.brief.items[0] = {
      ...tamperedPayload.project.brief.items[0]!,
      quote: 'invented quote',
    };
    const tamperedImport = importProjectFromJson(JSON.stringify(tamperedPayload));
    expect(tamperedImport.ok).toBe(true);
    if (tamperedImport.ok) {
      expect(tamperedImport.project.brief.items.some((i) => i.id === 'item-website')).toBe(false);
      expect(tamperedImport.warnings[0]).toContain('Removed 1 item(s) failing quote verification');
    }
  });

  it('imports legacy schemaVersion 1 exports and upgrades them to v2', () => {
    const legacyBrief = makeSampleBrief();
    const legacy = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-12T10:06:00Z',
      project: {
        id: legacyBrief.id,
        name: legacyBrief.name,
        brief: legacyBrief,
        createdAt: legacyBrief.createdAt,
        updatedAt: legacyBrief.updatedAt,
      },
    });

    const imported = importProjectFromJson(legacy);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      const brief = imported.project.brief;
      expect(brief.format).toBe('plain');
      expect(brief.messages?.length).toBe(1);
      expect(brief.enabledPackIds).toEqual(['core-web']);
      expect(brief.useChoiceQuestions).toBe(true);
      expect(brief.replyHistory[0]?.id).toMatch(/^reply-/);
    }
  });

  it('round-trips schemaVersion 2 projects including trail and roles', () => {
    const brief = makeSampleBrief({
      format: 'plain',
      enabledPackIds: ['core-web'],
      customWords: [],
      useChoiceQuestions: true,
      speakerRoles: { Client: 'client' },
      items: [
        {
          id: 'item-website',
          kind: 'confirmed',
          label: 'website',
          quote: 'website',
          span: [15, 22],
          status: 'settled',
          priority: 0,
          trail: [
            {
              type: 'quoted',
              at: '2026-12-12T10:00:00Z',
              source: 'request',
              quote: 'website',
              span: [15, 22],
            },
          ],
        },
      ],
    });

    const exported = exportProjectToJson(brief);
    const payload = JSON.parse(exported) as { schemaVersion: number };
    expect(payload.schemaVersion).toBe(2);

    const first = importProjectFromJson(exported);
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = importProjectFromJson(exportProjectToJson(first.project));
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    expect(second.project.brief).toEqual(first.project.brief);
    expect(second.project.brief.items[0]?.trail?.[0]?.type).toBe('quoted');
  });
});
