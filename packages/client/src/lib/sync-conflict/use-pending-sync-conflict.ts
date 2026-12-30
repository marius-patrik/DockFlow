import { useSyncExternalStore } from 'react';
import { listeners, type PendingSyncConflict, pendingState } from './pending-sync-conflict';

export function usePendingSyncConflict(): PendingSyncConflict | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pendingState.current,
    () => null,
  );
}
