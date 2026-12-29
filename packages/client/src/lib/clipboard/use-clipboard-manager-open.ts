import { useSyncExternalStore } from 'react';
import { clipboardManagerState } from './clipboard-manager-state';

export function useClipboardManagerOpen(): boolean {
  useSyncExternalStore(
    (listener) => {
      clipboardManagerState.listeners.add(listener);
      return () => clipboardManagerState.listeners.delete(listener);
    },
    () => clipboardManagerState.open,
    () => clipboardManagerState.open,
  );
  return clipboardManagerState.open;
}
