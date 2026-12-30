export const STORAGE_KEY = 'dockflow.db.query-history.v1';

/** Minimal storage surface, injectable for tests. */
export interface QueryHistoryStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}
