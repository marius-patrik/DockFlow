import { useSyncExternalStore } from 'react';
import { clipboardHistoryState } from './clipboard-history-state';
import type { ClipboardHistoryItem } from './clipboard-types';

export function useClipboardHistory(): ClipboardHistoryItem[] {
  useSyncExternalStore(
    (listener) => {
      clipboardHistoryState.listeners.add(listener);
      return () => clipboardHistoryState.listeners.delete(listener);
    },
    () => clipboardHistoryState.version,
    () => clipboardHistoryState.version,
  );
  return clipboardHistoryState.items;
}
