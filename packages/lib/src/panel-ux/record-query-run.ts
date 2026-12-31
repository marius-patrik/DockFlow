import { QUERY_HISTORY_LIMIT, type QueryRun } from './query-history-types';

/**
 * Prepend a run to the history (UX §20 Database, TODO row 61):
 * re-running the same SQL on the same connection moves it to the
 * front instead of duplicating it, and the list caps at the limit.
 */
export function recordQueryRun(history: QueryRun[], run: QueryRun): QueryRun[] {
  const sql = run.sql.trim();
  if (!sql) return history;
  const rest = history.filter(
    (entry) => !(entry.sql.trim() === sql && entry.connectionId === run.connectionId),
  );
  return [{ ...run, sql }, ...rest].slice(0, QUERY_HISTORY_LIMIT);
}
