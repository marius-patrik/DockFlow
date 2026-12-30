import { emit } from './notifications-emit';

export type SyncState = 'saved' | 'syncing' | 'offline' | 'conflict';

/** Mutable sync status shared by the split sync-status units. */
export const syncStatusState: { state: SyncState; inFlight: number } = {
  state: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved',
  inFlight: 0,
};

export const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => emit('offline'));
  window.addEventListener('online', () => emit(syncStatusState.inFlight > 0 ? 'syncing' : 'saved'));
}
