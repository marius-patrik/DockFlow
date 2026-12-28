import { layoutHistoryStorageKey } from './layout-history-storage-key';
import type { LayoutHistory } from './layout-history-types';
import { parseLayoutHistory } from './parse-layout-history';

/** Read the persisted ring; any storage failure reads as empty. */
export function loadLayoutHistory(): LayoutHistory {
  try {
    return parseLayoutHistory(window.localStorage.getItem(layoutHistoryStorageKey()));
  } catch {
    return { entries: [], index: -1 };
  }
}
