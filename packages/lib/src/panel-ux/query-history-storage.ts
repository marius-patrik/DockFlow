import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parseQueryHistoryStore } from './parse-query-history-store';
import type { QueryHistoryStore } from './query-history-types';

const STORAGE_KEY = 'dockflow.db.query-history.v1';

/** Minimal storage surface, injectable for tests. */
export interface QueryHistoryStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): QueryHistoryStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open query history storage',
      error,
      'private-mode storage refusal leaves query history in-memory only',
    );
    return null;
  }
}

/**
 * Account-scoped query history + saved queries (UX §20 Database,
 * TODO row 61): an account switch never surfaces the previous
 * account's SQL. Failures read as empty and never crash the panel.
 */
export function loadQueryHistoryStore(
  storage: QueryHistoryStorage | null = defaultStorage(),
): QueryHistoryStore {
  if (!storage) return { history: [], saved: [] };
  try {
    const raw = storage.getItem(accountMirrorKey(STORAGE_KEY));
    return raw === null ? { history: [], saved: [] } : parseQueryHistoryStore(JSON.parse(raw));
  } catch (error) {
    ignoreCaughtError(
      'load query history',
      error,
      'junk or unreadable storage reads as an empty history',
    );
    return { history: [], saved: [] };
  }
}

export function saveQueryHistoryStore(
  store: QueryHistoryStore,
  storage: QueryHistoryStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    if (store.history.length === 0 && store.saved.length === 0) {
      storage.removeItem(accountMirrorKey(STORAGE_KEY));
    } else {
      storage.setItem(accountMirrorKey(STORAGE_KEY), JSON.stringify(store));
    }
  } catch {
    // History is a convenience, never a crash.
  }
}
