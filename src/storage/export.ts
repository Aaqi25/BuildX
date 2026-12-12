import type { Brief, Deliverable, Item } from '../engine/types';
import {
  CURRENT_SCHEMA_VERSION,
  isRecord,
  isValidBrief,
  normalizeBrief,
  type ProjectRecord,
} from './migrate';

export const READINGS_LABEL = 'Possible readings (not facts)';
export const MANUAL_ITEM_LABEL = 'added by you';

export interface ExportedProjectFile {
  schemaVersion: 1;
  exportedAt: string;
  project: ProjectRecord;
}

export type VerifyBriefFn = (brief: Brief) => { brief: Brief; dropped: string[] };

export type ImportProjectResult =
  | {
      ok: true;
      project: ProjectRecord;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

function formatStatusSuffix(item: Item): string {
  const parts: string[] = [`status: ${item.status}`];
  if (item.manual) {
    parts.push(MANUAL_ITEM_LABEL);
  }
  return `(${parts.join(', ')})`;
}

function getQuestionItems(brief: Brief): Item[] {
  return brief.items.filter(
    (item) =>
      (item.kind === 'unclear' || item.kind === 'missing') &&
      typeof item.question === 'string' &&
      item.question.trim().length > 0,
  );
}

function formatDeliverableLine(deliverable: Deliverable): string {
  const flags: string[] = [];
  if (deliverable.tbc) {
    flags.push('TBC');
  }
  if (deliverable.manual) {
    flags.push(MANUAL_ITEM_LABEL);
  }
  const suffix = flags.length > 0 ? ` [${flags.join(', ')}]` : '';
  return `${deliverable.text}${suffix}`;
}

/**
 * Exports a Brief to plain text (.txt), preserving Section 4 structure and I1-I4 labels.
 */
export function exportBriefToText(brief: Brief): string {
  const lines: string[] = [];
  const title = brief.name?.trim() || 'Draft Brief';
  lines.push(`QuoteTrail Brief: ${title}`);
  lines.push('');

  const confirmed = brief.items.filter((item) => item.kind === 'confirmed');
  const unclear = brief.items.filter((item) => item.kind === 'unclear');
  const missing = brief.items.filter((item) => item.kind === 'missing');
  const questions = getQuestionItems(brief);

  lines.push('1. Confirmed requirements');
  if (confirmed.length === 0) {
    lines.push('- None');
  } else {
    for (const item of confirmed) {
      const quotePart = item.quote ? ` — "${item.quote}"` : '';
      lines.push(`- [CONFIRMED] ${item.label}${quotePart} ${formatStatusSuffix(item)}`);
    }
  }
  lines.push('');

  lines.push('2. Unclear wording');
  if (unclear.length === 0) {
    lines.push('- None');
  } else {
    for (const item of unclear) {
      const quotePart = item.quote ? ` "${item.quote}"` : '';
      lines.push(`- [UNCLEAR] ${item.label}${quotePart} ${formatStatusSuffix(item)}`);
      if (item.reason) {
        lines.push(`  Reason: ${item.reason}`);
      }
      if (item.readings && item.readings.length > 0) {
        lines.push(`  ${READINGS_LABEL}: ${item.readings.join('; ')}`);
      }
      if (item.question) {
        lines.push(`  [QUESTION] ${item.question}`);
      }
      if (item.answer) {
        lines.push(`  Reply quote: "${item.answer.text}"`);
      }
    }
  }
  lines.push('');

  lines.push('3. Missing decisions');
  if (missing.length === 0) {
    lines.push('- None');
  } else {
    for (const item of missing) {
      lines.push(`- [MISSING] ${item.label} ${formatStatusSuffix(item)}`);
      if (item.question) {
        lines.push(`  [QUESTION] ${item.question}`);
      }
      if (item.answer) {
        lines.push(`  Reply quote: "${item.answer.text}"`);
      }
    }
  }
  lines.push('');

  lines.push('4. Deliverables checklist');
  if (brief.deliverables.length === 0) {
    lines.push('- None');
  } else {
    for (const deliverable of brief.deliverables) {
      lines.push(`- ${formatDeliverableLine(deliverable)}`);
    }
  }
  lines.push('');

  lines.push('5. Questions for the client');
  if (questions.length === 0) {
    lines.push('- None');
  } else {
    questions.forEach((item, index) => {
      const manualTag = item.manual ? ` (${MANUAL_ITEM_LABEL})` : '';
      lines.push(`${index + 1}. [QUESTION] ${item.label}: ${item.question}${manualTag}`);
    });
  }

  const latestSnapshot = brief.snapshots[brief.snapshots.length - 1];
  if (latestSnapshot) {
    lines.push('');
    lines.push(`Agreement Snapshot (v${latestSnapshot.version})`);
    lines.push(latestSnapshot.text);
  }

  return lines.join('\n');
}

/**
 * Exports a Brief to Markdown (.md), preserving Section 4 structure and I1-I4 labels.
 */
export function exportBriefToMarkdown(brief: Brief): string {
  const lines: string[] = [];
  const title = brief.name?.trim() || 'Draft Brief';
  lines.push(`# QuoteTrail Brief: ${title}`);
  lines.push('');

  const confirmed = brief.items.filter((item) => item.kind === 'confirmed');
  const unclear = brief.items.filter((item) => item.kind === 'unclear');
  const missing = brief.items.filter((item) => item.kind === 'missing');
  const questions = getQuestionItems(brief);

  lines.push('## 1. Confirmed requirements');
  if (confirmed.length === 0) {
    lines.push('- None');
  } else {
    for (const item of confirmed) {
      const quotePart = item.quote ? ` — > "${item.quote}"` : '';
      lines.push(`- **CONFIRMED** **${item.label}**${quotePart} ${formatStatusSuffix(item)}`);
    }
  }
  lines.push('');

  lines.push('## 2. Unclear wording');
  if (unclear.length === 0) {
    lines.push('- None');
  } else {
    for (const item of unclear) {
      const quotePart = item.quote ? ` "${item.quote}"` : '';
      lines.push(`- **UNCLEAR** **${item.label}**${quotePart} ${formatStatusSuffix(item)}`);
      if (item.reason) {
        lines.push(`  - Reason: ${item.reason}`);
      }
      if (item.readings && item.readings.length > 0) {
        lines.push(`  - **${READINGS_LABEL}:** ${item.readings.join('; ')}`);
      }
      if (item.question) {
        lines.push(`  - **QUESTION:** ${item.question}`);
      }
      if (item.answer) {
        lines.push(`  - Reply quote: "${item.answer.text}"`);
      }
    }
  }
  lines.push('');

  lines.push('## 3. Missing decisions');
  if (missing.length === 0) {
    lines.push('- None');
  } else {
    for (const item of missing) {
      lines.push(`- **MISSING** **${item.label}** ${formatStatusSuffix(item)}`);
      if (item.question) {
        lines.push(`  - **QUESTION:** ${item.question}`);
      }
      if (item.answer) {
        lines.push(`  - Reply quote: "${item.answer.text}"`);
      }
    }
  }
  lines.push('');

  lines.push('## 4. Deliverables checklist');
  if (brief.deliverables.length === 0) {
    lines.push('- None');
  } else {
    for (const deliverable of brief.deliverables) {
      const checkbox = deliverable.tbc ? '[ ]' : '[x]';
      lines.push(`- ${checkbox} ${formatDeliverableLine(deliverable)}`);
    }
  }
  lines.push('');

  lines.push('## 5. Questions for the client');
  if (questions.length === 0) {
    lines.push('- None');
  } else {
    questions.forEach((item, index) => {
      const manualTag = item.manual ? ` (${MANUAL_ITEM_LABEL})` : '';
      lines.push(`${index + 1}. **QUESTION** (${item.label}): ${item.question}${manualTag}`);
    });
  }

  const latestSnapshot = brief.snapshots[brief.snapshots.length - 1];
  if (latestSnapshot) {
    lines.push('');
    lines.push(`## Agreement Snapshot (v${latestSnapshot.version})`);
    lines.push(latestSnapshot.text);
  }

  return lines.join('\n');
}

function toProjectRecord(input: ProjectRecord | Brief): ProjectRecord {
  if ('brief' in input) {
    return {
      ...input,
      brief: {
        ...input.brief,
        name: input.name,
      },
    };
  }
  const name = input.name?.trim() || 'Untitled Project';
  return {
    id: input.id,
    name,
    brief: {
      ...input,
      name,
    },
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

/**
 * Exports a project (or Brief) into a versioned JSON string.
 */
export function exportProjectToJson(projectOrBrief: ProjectRecord | Brief): string {
  const project = toProjectRecord(projectOrBrief);
  const payload: ExportedProjectFile = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    project,
  };
  return JSON.stringify(payload, null, 2);
}

function enforceQuoteIntegrity(brief: Brief): { brief: Brief; dropped: string[] } {
  const dropped: string[] = [];
  const validItems = brief.items.filter((item) => {
    if (item.quote === undefined && item.span === undefined) {
      return true;
    }
    if (item.quote === undefined || item.span === undefined) {
      dropped.push(item.id);
      return false;
    }
    const [start, end] = item.span;
    if (start < 0 || end > brief.raw.length || brief.raw.slice(start, end) !== item.quote) {
      dropped.push(item.id);
      return false;
    }
    return true;
  });

  if (dropped.length === 0) {
    return { brief, dropped };
  }

  return {
    brief: {
      ...brief,
      items: validItems,
    },
    dropped,
  };
}

export interface ImportProjectOptions {
  verifyFn?: VerifyBriefFn;
}

/**
 * Imports and strictly validates a project JSON file, enforcing schema checks and I1 quote integrity.
 */
export function importProjectFromJson(
  jsonText: string,
  options: ImportProjectOptions = {},
): ImportProjectResult {
  if (typeof jsonText !== 'string' || jsonText.trim().length === 0) {
    return { ok: false, error: 'Import file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Invalid JSON file.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Invalid project JSON: expected an object.' };
  }

  if (typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported project schema version: ${String(parsed.schemaVersion)}.`,
    };
  }

  const warnings: string[] = [];
  let candidateProject: ProjectRecord | null = null;

  if ('project' in parsed) {
    if (!isRecord(parsed.project)) {
      return { ok: false, error: 'Invalid project JSON: "project" must be an object.' };
    }
    const rawProject = parsed.project;
    if (!isValidBrief(rawProject.brief)) {
      const migrated = normalizeBrief(rawProject.brief);
      if (!migrated) {
        return { ok: false, error: 'Invalid project JSON: brief data failed validation.' };
      }
      warnings.push('Migrated legacy brief fields during import.');
      const name =
        typeof rawProject.name === 'string' && rawProject.name.trim().length > 0
          ? rawProject.name.trim()
          : migrated.name?.trim() || 'Imported Project';
      candidateProject = {
        id:
          typeof rawProject.id === 'string' && rawProject.id.trim().length > 0
            ? rawProject.id
            : migrated.id,
        name,
        brief: { ...migrated, name },
        createdAt:
          typeof rawProject.createdAt === 'string' ? rawProject.createdAt : migrated.createdAt,
        updatedAt:
          typeof rawProject.updatedAt === 'string' ? rawProject.updatedAt : migrated.updatedAt,
      };
    } else {
      const name =
        typeof rawProject.name === 'string' && rawProject.name.trim().length > 0
          ? rawProject.name.trim()
          : rawProject.brief.name?.trim() || 'Imported Project';
      candidateProject = {
        id:
          typeof rawProject.id === 'string' && rawProject.id.trim().length > 0
            ? rawProject.id
            : rawProject.brief.id,
        name,
        brief: { ...rawProject.brief, name },
        createdAt:
          typeof rawProject.createdAt === 'string'
            ? rawProject.createdAt
            : rawProject.brief.createdAt,
        updatedAt:
          typeof rawProject.updatedAt === 'string'
            ? rawProject.updatedAt
            : rawProject.brief.updatedAt,
      };
    }
  } else if ('brief' in parsed) {
    const brief = normalizeBrief(parsed.brief);
    if (!brief) {
      return { ok: false, error: 'Invalid project JSON: brief data failed validation.' };
    }
    const name =
      typeof parsed.name === 'string' && parsed.name.trim().length > 0
        ? parsed.name.trim()
        : brief.name?.trim() || 'Imported Project';
    candidateProject = {
      id: typeof parsed.id === 'string' && parsed.id.trim().length > 0 ? parsed.id : brief.id,
      name,
      brief: { ...brief, name },
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : brief.createdAt,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : brief.updatedAt,
    };
  } else {
    const brief = normalizeBrief(parsed);
    if (!brief) {
      return { ok: false, error: 'Invalid project JSON: unrecognized structure.' };
    }
    const name = brief.name?.trim() || 'Imported Project';
    candidateProject = {
      id: brief.id,
      name,
      brief: { ...brief, name },
      createdAt: brief.createdAt,
      updatedAt: brief.updatedAt,
    };
  }

  const verify = options.verifyFn ?? enforceQuoteIntegrity;
  const verified = verify(candidateProject.brief);
  const integrityResult = enforceQuoteIntegrity(verified.brief);
  const allDropped = [...new Set([...verified.dropped, ...integrityResult.dropped])];
  if (allDropped.length > 0) {
    warnings.push(`Removed ${allDropped.length} item(s) failing quote verification.`);
  }

  return {
    ok: true,
    project: {
      ...candidateProject,
      brief: integrityResult.brief,
    },
    warnings,
  };
}

export function buildExportFilename(name: string | undefined, ext: 'txt' | 'md' | 'json'): string {
  const slug = (name ?? 'quotetrail-brief')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = slug.length > 0 ? slug : 'quotetrail-brief';
  return `${base}.${ext}`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
  return true;
}
