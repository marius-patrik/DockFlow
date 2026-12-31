import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { type QueryHistoryStorage, STORAGE_KEY } from './query-history-storage';
import { defaultStorage } from './query-history-storage-default-storage';
import type { QueryHistoryStore } from './query-history-types';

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
