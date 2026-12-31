/** One executed SQL statement, newest first in the history list. */
export interface QueryRun {
  sql: string;
  connectionId: number | null;
  ranAt: number;
  ok: boolean;
}

/** A named SQL statement the user kept for reuse. */
export interface SavedQuery {
  name: string;
  sql: string;
  connectionId: number | null;
  savedAt: number;
}

export interface QueryHistoryStore {
  history: QueryRun[];
  saved: SavedQuery[];
}

export const QUERY_HISTORY_LIMIT = 50;
export const SAVED_QUERY_LIMIT = 100;
