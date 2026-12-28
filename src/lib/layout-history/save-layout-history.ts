import { layoutHistoryStorageKey } from './layout-history-storage-key';
import type { LayoutHistory } from './layout-history-types';

/** Persist the ring; quota/private-mode failures are silent. */
export function saveLayoutHistory(history: LayoutHistory): void {
  try {
    window.localStorage.setItem(layoutHistoryStorageKey(), JSON.stringify(history));
  } catch {
    // History is a safety net, never a crash.
  }
}
