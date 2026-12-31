import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parseQueryHistoryStore } from './parse-query-history-store';
import { type QueryHistoryStorage, STORAGE_KEY } from './query-history-storage';
import { defaultStorage } from './query-history-storage-default-storage';
import type { QueryHistoryStore } from './query-history-types';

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
