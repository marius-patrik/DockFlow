import { SAVED_QUERY_LIMIT, type SavedQuery } from './query-history-types';
import { savedQueryName } from './saved-query-name';

/**
 * Save a query under its derived name (UX §20 Database, TODO row 61):
 * saving the same SQL again refreshes the existing entry in place at
 * the front; distinct SQL sharing a derived name gets a suffix.
 */
export function upsertSavedQuery(
  saved: SavedQuery[],
  sql: string,
  connectionId: number | null,
  savedAt: number,
): SavedQuery[] {
  const trimmed = sql.trim();
  if (!trimmed) return saved;
  const rest = saved.filter(
    (entry) => !(entry.sql.trim() === trimmed && entry.connectionId === connectionId),
  );
  const base = savedQueryName(trimmed);
  let name = base;
  for (let suffix = 2; rest.some((entry) => entry.name === name); suffix += 1) {
    name = `${base} (${suffix})`;
  }
  return [{ name, sql: trimmed, connectionId, savedAt }, ...rest].slice(0, SAVED_QUERY_LIMIT);
}
