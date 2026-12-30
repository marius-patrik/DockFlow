/**
 * Sync status (.agents/requirements/setup-state.md): one observable state for
 * account sync — saved / syncing / offline / conflict — fed by the
 * layout + settings save queues and browser online/offline events.
 * The sync-status shell element renders it; failures stop being silent.
 */
import { useSyncExternalStore } from 'react';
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

export { reportSyncFailure } from './report-sync-failure';
export { reportSyncStart } from './report-sync-start';
export { reportSyncSuccess } from './report-sync-success';
export { useSyncState } from './use-sync-state';
