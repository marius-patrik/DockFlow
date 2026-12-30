import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/** Saved GitHub issue/PR thread filters (§20 GitHub, TODO row 59). */

export interface ThreadFilterFields {
  query: string;
  label: string;
  author: string;
  assignee: string;
  mentioned: string;
  milestone: string;
  reviewer: string;
  draft: '' | 'true' | 'false';
}

export interface SavedThreadFilter {
  name: string;
  kind: 'issue' | 'pull';
  value: ThreadFilterFields;
}

export const SAVED_THREAD_FILTERS_KEY = 'dockflow.github.savedThreadFilters.v1';

const FIELDS = [
  'query',
  'label',
  'author',
  'assignee',
  'mentioned',
  'milestone',
  'reviewer',
] as const;

function parseFields(raw: unknown): ThreadFilterFields | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const value = {} as Record<string, string>;
  for (const field of FIELDS) {
    value[field] = typeof record[field] === 'string' ? record[field] : '';
  }
  value.draft = record.draft === 'true' || record.draft === 'false' ? record.draft : '';
  return value as unknown as ThreadFilterFields;
}

/** Parse persisted saved filters for one kind; malformed entries drop. */
export function parseSavedThreadFilters(
  raw: string | null,
  kind: 'issue' | 'pull',
): SavedThreadFilter[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const filters: SavedThreadFilter[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      const value = parseFields(record.value);
      if (typeof record.name !== 'string' || !record.name.trim() || !value) continue;
      if (record.kind !== kind) continue;
      filters.push({ name: record.name.trim(), kind, value });
    }
    return filters;
  } catch (error) {
    ignoreCaughtError('parse saved thread filters', error, 'junk persisted filters read as none');
    return [];
  }
}
