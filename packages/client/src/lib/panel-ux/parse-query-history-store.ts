import type { QueryHistoryStore, QueryRun, SavedQuery } from './query-history-types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseRun(value: unknown): QueryRun | null {
  if (!isRecord(value) || typeof value.sql !== 'string' || !value.sql.trim()) return null;
  return {
    sql: value.sql,
    connectionId: typeof value.connectionId === 'number' ? value.connectionId : null,
    ranAt: typeof value.ranAt === 'number' ? value.ranAt : 0,
    ok: value.ok === true,
  };
}

function parseSaved(value: unknown): SavedQuery | null {
  if (
    !isRecord(value) ||
    typeof value.name !== 'string' ||
    !value.name ||
    typeof value.sql !== 'string' ||
    !value.sql.trim()
  ) {
    return null;
  }
  return {
    name: value.name,
    sql: value.sql,
    connectionId: typeof value.connectionId === 'number' ? value.connectionId : null,
    savedAt: typeof value.savedAt === 'number' ? value.savedAt : 0,
  };
}

/** Parse a persisted store; malformed entries drop, never throw. */
export function parseQueryHistoryStore(value: unknown): QueryHistoryStore {
  if (!isRecord(value)) return { history: [], saved: [] };
  const history = Array.isArray(value.history)
    ? value.history.map(parseRun).filter((entry): entry is QueryRun => entry !== null)
    : [];
  const saved = Array.isArray(value.saved)
    ? value.saved.map(parseSaved).filter((entry): entry is SavedQuery => entry !== null)
    : [];
  return { history, saved };
}
