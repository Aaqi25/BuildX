import { stableHash } from '../engine/hash';
import { parseMessages } from '../engine/parse';
import type {
  AnswerType,
  Brief,
  Deliverable,
  Item,
  Kind,
  Message,
  Option,
  ReplyEntry,
  RiskWordEntry,
  Role,
  SnapshotEntry,
  Status,
  TrailEvent,
} from '../engine/types';

export const CURRENT_SCHEMA_VERSION = 2 as const;

export type ThemePreference = 'light' | 'dark' | 'system';

export interface ProjectRecord {
  id: string;
  name: string;
  brief: Brief;
  createdAt: string;
  updatedAt: string;
}

export interface StoredState {
  schemaVersion: 2;
  activeProjectId: string | null;
  projects: ProjectRecord[];
  theme?: ThemePreference;
}

export interface MigrationResult {
  state: StoredState;
  migrated: boolean;
  warnings: string[];
}

export interface ParseStoredStateResult extends MigrationResult {
  valid: boolean;
}

const VALID_KINDS: ReadonlySet<Kind> = new Set(['confirmed', 'unclear', 'missing']);
const VALID_STATUSES: ReadonlySet<Status> = new Set([
  'open',
  'settled',
  'partial',
  'deflected',
  'conflicts',
]);
const VALID_ANSWER_TYPES: ReadonlySet<AnswerType> = new Set([
  'date',
  'count',
  'person',
  'criteria',
]);
const VALID_THEMES: ReadonlySet<ThemePreference> = new Set(['light', 'dark', 'system']);
const VALID_ROLES: ReadonlySet<Role> = new Set(['client', 'me', 'ignored', 'unknown']);
const VALID_FORMATS: ReadonlySet<string> = new Set(['plain', 'whatsapp', 'email']);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isValidSpan(value: unknown): value is [number, number] {
  if (!Array.isArray(value) || value.length !== 2) {
    return false;
  }
  const start = value[0];
  const end = value[1];
  return (
    typeof start === 'number' &&
    typeof end === 'number' &&
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end >= start
  );
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isRoleMap(value: unknown): value is Record<string, Role> {
  if (!isRecord(value)) {
    return false;
  }
  return Object.values(value).every(
    (role) => typeof role === 'string' && VALID_ROLES.has(role as Role),
  );
}

function isOption(value: unknown): value is Option {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    ['A', 'B', 'C', 'D', 'E'].includes(value.key) &&
    typeof value.text === 'string' &&
    (value.other === undefined || typeof value.other === 'boolean')
  );
}

function isMessage(value: unknown): value is Message {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.speaker === 'string' &&
    typeof value.role === 'string' &&
    VALID_ROLES.has(value.role as Role) &&
    isValidSpan(value.headerSpan) &&
    isValidSpan(value.bodySpan) &&
    typeof value.quotable === 'boolean' &&
    (value.timestamp === undefined || typeof value.timestamp === 'string') &&
    (value.quotedReplySpans === undefined ||
      (Array.isArray(value.quotedReplySpans) && value.quotedReplySpans.every(isValidSpan))) &&
    (value.nonQuotableSpans === undefined ||
      (Array.isArray(value.nonQuotableSpans) && value.nonQuotableSpans.every(isValidSpan)))
  );
}

function isTrailEvent(value: unknown): value is TrailEvent {
  if (!isRecord(value) || typeof value.type !== 'string' || typeof value.at !== 'string') {
    return false;
  }
  switch (value.type) {
    case 'quoted':
      return (
        typeof value.quote === 'string' &&
        isValidSpan(value.span) &&
        (value.messageId === undefined || typeof value.messageId === 'string')
      );
    case 'asked':
      return typeof value.askedNumber === 'number' && typeof value.question === 'string';
    case 'answered':
    case 'confirmed':
      return (
        typeof value.replyId === 'string' &&
        typeof value.quote === 'string' &&
        isValidSpan(value.span) &&
        (value.type !== 'answered' ||
          (typeof value.status === 'string' && VALID_STATUSES.has(value.status as Status)))
      );
    case 'overridden':
      return (
        typeof value.from === 'string' &&
        VALID_STATUSES.has(value.from as Status) &&
        typeof value.to === 'string' &&
        VALID_STATUSES.has(value.to as Status)
      );
    case 'snapshotted':
      return typeof value.version === 'number';
    case 'later':
      return (
        typeof value.requestId === 'string' &&
        typeof value.quote === 'string' &&
        isValidSpan(value.span) &&
        (value.relation === 'covered' ||
          value.relation === 'not-covered' ||
          value.relation === 'differs')
      );
    default:
      return false;
  }
}

function isCustomWord(value: unknown): value is RiskWordEntry {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    isStringArray(value.phrases) &&
    isStringArray(value.patterns) &&
    typeof value.severity === 'number' &&
    typeof value.reason === 'string' &&
    isStringArray(value.readings) &&
    typeof value.question === 'string'
  );
}

function isValidItemAnswer(
  value: unknown,
): value is { text: string; span: [number, number]; replyIndex?: number } {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.text !== 'string' || !isValidSpan(value.span)) {
    return false;
  }
  if (
    value.replyIndex !== undefined &&
    (typeof value.replyIndex !== 'number' ||
      !Number.isInteger(value.replyIndex) ||
      value.replyIndex < 0)
  ) {
    return false;
  }
  return true;
}

export function isValidItem(value: unknown): value is Item {
  if (!isRecord(value)) {
    return false;
  }
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.label)) {
    return false;
  }
  if (typeof value.kind !== 'string' || !VALID_KINDS.has(value.kind as Kind)) {
    return false;
  }
  if (typeof value.status !== 'string' || !VALID_STATUSES.has(value.status as Status)) {
    return false;
  }
  if (typeof value.priority !== 'number' || !Number.isFinite(value.priority)) {
    return false;
  }
  if (value.quote !== undefined && typeof value.quote !== 'string') {
    return false;
  }
  if (value.span !== undefined && !isValidSpan(value.span)) {
    return false;
  }
  if (
    value.matchCount !== undefined &&
    (typeof value.matchCount !== 'number' ||
      !Number.isInteger(value.matchCount) ||
      value.matchCount < 1)
  ) {
    return false;
  }
  if (
    value.allSpans !== undefined &&
    (!Array.isArray(value.allSpans) || !value.allSpans.every(isValidSpan))
  ) {
    return false;
  }
  if (value.reason !== undefined && typeof value.reason !== 'string') {
    return false;
  }
  if (value.readings !== undefined && !isStringArray(value.readings)) {
    return false;
  }
  if (value.question !== undefined && typeof value.question !== 'string') {
    return false;
  }
  if (
    value.answerType !== undefined &&
    (typeof value.answerType !== 'string' ||
      !VALID_ANSWER_TYPES.has(value.answerType as AnswerType))
  ) {
    return false;
  }
  if (value.answer !== undefined && !isValidItemAnswer(value.answer)) {
    return false;
  }
  if (value.manual !== undefined && typeof value.manual !== 'boolean') {
    return false;
  }
  if (value.messageId !== undefined && typeof value.messageId !== 'string') {
    return false;
  }
  if (
    value.options !== undefined &&
    (!Array.isArray(value.options) || !value.options.every(isOption))
  ) {
    return false;
  }
  if (value.askedNumber !== undefined && typeof value.askedNumber !== 'number') {
    return false;
  }
  if (value.askedAt !== undefined && typeof value.askedAt !== 'string') {
    return false;
  }
  if (value.chosen !== undefined) {
    if (
      !isRecord(value.chosen) ||
      typeof value.chosen.key !== 'string' ||
      typeof value.chosen.replyId !== 'string' ||
      typeof value.chosen.quote !== 'string' ||
      !isValidSpan(value.chosen.span)
    ) {
      return false;
    }
  }
  if (
    value.trail !== undefined &&
    (!Array.isArray(value.trail) || !value.trail.every(isTrailEvent))
  ) {
    return false;
  }
  if (value.stale !== undefined && typeof value.stale !== 'boolean') {
    return false;
  }
  return true;
}

export function isValidDeliverable(value: unknown): value is Deliverable {
  if (!isRecord(value)) {
    return false;
  }
  if (
    !isNonEmptyString(value.id) ||
    typeof value.text !== 'string' ||
    typeof value.tbc !== 'boolean'
  ) {
    return false;
  }
  if (value.sourceItemId !== undefined && typeof value.sourceItemId !== 'string') {
    return false;
  }
  if (value.manual !== undefined && typeof value.manual !== 'boolean') {
    return false;
  }
  return true;
}

function isValidReplyEntry(value: unknown): value is ReplyEntry {
  return (
    isRecord(value) &&
    typeof value.at === 'string' &&
    typeof value.text === 'string' &&
    (value.id === undefined || typeof value.id === 'string')
  );
}

function isValidSnapshotEntry(value: unknown): value is SnapshotEntry {
  if (
    !isRecord(value) ||
    typeof value.version !== 'number' ||
    !Number.isInteger(value.version) ||
    value.version < 1 ||
    typeof value.at !== 'string' ||
    typeof value.text !== 'string'
  ) {
    return false;
  }
  if (value.includedItemIds !== undefined && !isStringArray(value.includedItemIds)) {
    return false;
  }
  if (value.confirmation !== undefined) {
    const confirmation = value.confirmation;
    if (
      !isRecord(confirmation) ||
      typeof confirmation.status !== 'string' ||
      !['confirmed', 'acknowledged', 'conditional', 'unclear', 'changes'].includes(
        confirmation.status,
      ) ||
      typeof confirmation.replyId !== 'string' ||
      typeof confirmation.quote !== 'string' ||
      !isValidSpan(confirmation.span) ||
      typeof confirmation.at !== 'string'
    ) {
      return false;
    }
  }
  return true;
}

export function isValidBrief(value: unknown): value is Brief {
  if (!isRecord(value)) {
    return false;
  }
  if (!isNonEmptyString(value.id) || typeof value.raw !== 'string') {
    return false;
  }
  if (value.name !== undefined && typeof value.name !== 'string') {
    return false;
  }
  if (!Array.isArray(value.replyHistory) || !value.replyHistory.every(isValidReplyEntry)) {
    return false;
  }
  if (!Array.isArray(value.items) || !value.items.every(isValidItem)) {
    return false;
  }
  if (!Array.isArray(value.deliverables) || !value.deliverables.every(isValidDeliverable)) {
    return false;
  }
  if (!Array.isArray(value.snapshots) || !value.snapshots.every(isValidSnapshotEntry)) {
    return false;
  }
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') {
    return false;
  }
  if (
    value.format !== undefined &&
    (typeof value.format !== 'string' || !VALID_FORMATS.has(value.format))
  ) {
    return false;
  }
  if (
    value.messages !== undefined &&
    (!Array.isArray(value.messages) || !value.messages.every(isMessage))
  ) {
    return false;
  }
  if (value.speakerRoles !== undefined && !isRoleMap(value.speakerRoles)) {
    return false;
  }
  if (
    value.enabledPackIds !== undefined &&
    (!Array.isArray(value.enabledPackIds) ||
      !value.enabledPackIds.every((id) => typeof id === 'string'))
  ) {
    return false;
  }
  if (
    value.customWords !== undefined &&
    (!Array.isArray(value.customWords) || !value.customWords.every(isCustomWord))
  ) {
    return false;
  }
  if (value.useChoiceQuestions !== undefined && typeof value.useChoiceQuestions !== 'boolean') {
    return false;
  }
  if (
    value.laterRequests !== undefined &&
    (!Array.isArray(value.laterRequests) ||
      !value.laterRequests.every(
        (request) =>
          isRecord(request) &&
          typeof request.id === 'string' &&
          typeof request.at === 'string' &&
          typeof request.text === 'string' &&
          (request.messages === undefined ||
            (Array.isArray(request.messages) && request.messages.every(isMessage))),
      ))
  ) {
    return false;
  }
  return true;
}

function defaultRolesForMessages(messages: Message[]): Record<string, Role> {
  const speakers = Array.from(
    new Set(messages.map((message) => message.speaker).filter((name) => name.length > 0)),
  );
  const roles: Record<string, Role> = {};
  speakers.forEach((speaker, index) => {
    roles[speaker] = index === 0 ? 'client' : 'me';
  });
  return roles;
}

/**
 * Upgrades a validated v1 Brief to the v2 shape. All additions are literal
 * defaults; no quote is invented and no confirmed line changes (I1, I2).
 */
function upgradeBriefToV2(brief: Brief): Brief {
  const parsed = parseMessages(brief.raw);
  const messages = brief.messages ?? parsed.messages;
  const format = brief.format ?? parsed.format;
  const speakerRoles = brief.speakerRoles ?? defaultRolesForMessages(messages);
  const replyHistory = brief.replyHistory.map((entry, index) =>
    entry.id
      ? entry
      : { ...entry, id: `reply-${stableHash(`${entry.at}:${index}:${entry.text}`)}` },
  );

  return {
    ...brief,
    format,
    messages,
    speakerRoles,
    replyHistory,
    enabledPackIds: brief.enabledPackIds ?? ['core-web'],
    customWords: brief.customWords ?? [],
    useChoiceQuestions: brief.useChoiceQuestions ?? true,
    laterRequests: brief.laterRequests ?? [],
  };
}

/**
 * Normalizes a legacy or partial Brief-like object into a strict Brief,
 * returning null if essential structure is missing or corrupt.
 */
export function normalizeBrief(value: unknown): Brief | null {
  if (isValidBrief(value)) {
    return upgradeBriefToV2(value);
  }
  if (!isRecord(value)) {
    return null;
  }
  if (typeof value.raw !== 'string' || !Array.isArray(value.items)) {
    return null;
  }

  const now = new Date().toISOString();
  const id = isNonEmptyString(value.id) ? value.id : `brief-${Date.now()}`;
  const normalizedItems: Item[] = [];

  for (let i = 0; i < value.items.length; i += 1) {
    const rawItem = value.items[i];
    if (isValidItem(rawItem)) {
      normalizedItems.push(rawItem);
      continue;
    }
    if (!isRecord(rawItem)) {
      return null;
    }
    if (
      !isNonEmptyString(rawItem.label) ||
      typeof rawItem.kind !== 'string' ||
      !VALID_KINDS.has(rawItem.kind as Kind)
    ) {
      return null;
    }
    const kind = rawItem.kind as Kind;
    const status: Status =
      typeof rawItem.status === 'string' && VALID_STATUSES.has(rawItem.status as Status)
        ? (rawItem.status as Status)
        : kind === 'confirmed'
          ? 'settled'
          : 'open';
    const priority =
      typeof rawItem.priority === 'number' && Number.isFinite(rawItem.priority)
        ? rawItem.priority
        : kind === 'missing'
          ? 105
          : kind === 'unclear'
            ? 63
            : 0;

    const candidate: Item = {
      id: isNonEmptyString(rawItem.id) ? rawItem.id : `item-${i}`,
      kind,
      label: rawItem.label,
      status,
      priority,
    };

    if (typeof rawItem.quote === 'string') {
      candidate.quote = rawItem.quote;
    }
    if (isValidSpan(rawItem.span)) {
      candidate.span = rawItem.span;
    }
    if (typeof rawItem.reason === 'string') {
      candidate.reason = rawItem.reason;
    }
    if (isStringArray(rawItem.readings)) {
      candidate.readings = rawItem.readings;
    }
    if (typeof rawItem.question === 'string') {
      candidate.question = rawItem.question;
    }
    if (
      typeof rawItem.answerType === 'string' &&
      VALID_ANSWER_TYPES.has(rawItem.answerType as AnswerType)
    ) {
      candidate.answerType = rawItem.answerType as AnswerType;
    }
    if (isValidItemAnswer(rawItem.answer)) {
      candidate.answer = rawItem.answer;
    }
    if (typeof rawItem.manual === 'boolean') {
      candidate.manual = rawItem.manual;
    }

    normalizedItems.push(candidate);
  }

  const replyHistory: ReplyEntry[] = Array.isArray(value.replyHistory)
    ? value.replyHistory.filter(isValidReplyEntry)
    : [];

  const deliverables: Deliverable[] = Array.isArray(value.deliverables)
    ? value.deliverables.filter(isValidDeliverable)
    : [];

  const snapshots: SnapshotEntry[] = Array.isArray(value.snapshots)
    ? value.snapshots.filter(isValidSnapshotEntry)
    : [];

  const brief: Brief = {
    id,
    raw: value.raw,
    replyHistory,
    items: normalizedItems,
    deliverables,
    snapshots,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : now,
  };

  if (typeof value.name === 'string') {
    brief.name = value.name;
  }

  return upgradeBriefToV2(brief);
}

function normalizeProjectRecord(value: unknown, fallbackIndex: number): ProjectRecord | null {
  if (!isRecord(value)) {
    return null;
  }
  const brief = normalizeBrief(value.brief);
  if (!brief) {
    return null;
  }

  const id = isNonEmptyString(value.id) ? value.id : brief.id;
  const name = isNonEmptyString(value.name)
    ? value.name.trim()
    : isNonEmptyString(brief.name)
      ? brief.name.trim()
      : `Project ${fallbackIndex + 1}`;

  return {
    id,
    name,
    brief: { ...brief, id, name },
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : brief.createdAt,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : brief.updatedAt,
  };
}

export function createEmptyStoredState(): StoredState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeProjectId: null,
    projects: [],
  };
}

function resolveActiveProjectId(requestedId: unknown, projects: ProjectRecord[]): string | null {
  if (typeof requestedId === 'string' && projects.some((p) => p.id === requestedId)) {
    return requestedId;
  }
  return projects[0]?.id ?? null;
}

/**
 * Migrates unknown/legacy parsed storage data into a validated v1 StoredState.
 */
export function migrateStoredState(input: unknown): MigrationResult {
  const warnings: string[] = [];

  if (input === null || input === undefined) {
    return {
      state: createEmptyStoredState(),
      migrated: false,
      warnings,
    };
  }

  if (!isRecord(input)) {
    warnings.push('Stored data was not an object; reset to an empty workspace.');
    return {
      state: createEmptyStoredState(),
      migrated: true,
      warnings,
    };
  }

  const theme =
    typeof input.theme === 'string' && VALID_THEMES.has(input.theme as ThemePreference)
      ? (input.theme as ThemePreference)
      : undefined;

  // Empty object {}
  if (Object.keys(input).length === 0) {
    return {
      state: createEmptyStoredState(),
      migrated: true,
      warnings,
    };
  }

  // Unsupported future version
  if (typeof input.schemaVersion === 'number' && input.schemaVersion > CURRENT_SCHEMA_VERSION) {
    warnings.push(
      `Unsupported schemaVersion ${String(input.schemaVersion)}; reset to an empty workspace.`,
    );
    return {
      state: createEmptyStoredState(),
      migrated: true,
      warnings,
    };
  }

  // Current v2, or legacy v1/v0/unversioned { projects: [...] }
  if (Array.isArray(input.projects)) {
    const projects: ProjectRecord[] = [];
    for (let i = 0; i < input.projects.length; i += 1) {
      const normalized = normalizeProjectRecord(input.projects[i], i);
      if (normalized) {
        projects.push(normalized);
      } else {
        warnings.push(`Dropped invalid project entry at index ${i}.`);
      }
    }

    const activeProjectId = resolveActiveProjectId(input.activeProjectId, projects);
    const state: StoredState = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeProjectId,
      projects,
      ...(theme ? { theme } : {}),
    };

    const alreadyCurrent =
      input.schemaVersion === CURRENT_SCHEMA_VERSION &&
      warnings.length === 0 &&
      activeProjectId ===
        (typeof input.activeProjectId === 'string' ? input.activeProjectId : null);

    return {
      state,
      migrated: !alreadyCurrent,
      warnings,
    };
  }

  // Legacy { briefs: [...] } shape
  if (Array.isArray(input.briefs)) {
    const projects: ProjectRecord[] = [];
    for (let i = 0; i < input.briefs.length; i += 1) {
      const brief = normalizeBrief(input.briefs[i]);
      if (brief) {
        const name = isNonEmptyString(brief.name) ? brief.name.trim() : `Project ${i + 1}`;
        projects.push({
          id: brief.id,
          name,
          brief: { ...brief, name },
          createdAt: brief.createdAt,
          updatedAt: brief.updatedAt,
        });
      } else {
        warnings.push(`Dropped invalid legacy brief at index ${i}.`);
      }
    }

    return {
      state: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        activeProjectId: resolveActiveProjectId(input.activeProjectId, projects),
        projects,
        ...(theme ? { theme } : {}),
      },
      migrated: true,
      warnings,
    };
  }

  // Legacy single root Brief shape
  const singleBrief = normalizeBrief(input);
  if (singleBrief) {
    const name = isNonEmptyString(singleBrief.name) ? singleBrief.name.trim() : 'Untitled Project';
    const project: ProjectRecord = {
      id: singleBrief.id,
      name,
      brief: { ...singleBrief, name },
      createdAt: singleBrief.createdAt,
      updatedAt: singleBrief.updatedAt,
    };
    return {
      state: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        activeProjectId: project.id,
        projects: [project],
        ...(theme ? { theme } : {}),
      },
      migrated: true,
      warnings,
    };
  }

  // Fallback for unrecognized shapes
  warnings.push('Unrecognized storage shape; initialized empty schemaVersion 2 state.');
  return {
    state: {
      ...createEmptyStoredState(),
      ...(theme ? { theme } : {}),
    },
    migrated: true,
    warnings,
  };
}

/**
 * Safely parses raw JSON from storage and runs migration/validation.
 */
export function parseAndMigrateStoredState(rawJson: string): ParseStoredStateResult {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return {
      state: createEmptyStoredState(),
      migrated: false,
      valid: false,
      warnings: ['Empty storage payload.'],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      state: createEmptyStoredState(),
      migrated: true,
      valid: false,
      warnings: ['Stored JSON was malformed; initialized an empty workspace.'],
    };
  }

  const result = migrateStoredState(parsed);
  return {
    ...result,
    valid: result.warnings.length === 0,
  };
}
