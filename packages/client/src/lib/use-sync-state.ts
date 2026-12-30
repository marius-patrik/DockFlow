import { useSyncExternalStore } from 'react';
import { listeners, type SyncState, syncStatusState } from './sync-status';

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => syncStatusState.state,
    () => 'saved' as SyncState,
  );
}
