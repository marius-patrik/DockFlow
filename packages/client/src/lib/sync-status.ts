/**
 * Sync status (.agents/notes/requirements/setup-state.md): one observable state for
 * account sync — saved / syncing / offline / conflict — fed by the
 * layout + settings save queues and browser online/offline events.
 * The sync-status shell element renders it; failures stop being silent.
 */
import { useSyncExternalStore } from 'react';

export type SyncState = 'saved' | 'syncing' | 'offline' | 'conflict';

let state: SyncState =
  typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved';
let inFlight = 0;
const listeners = new Set<() => void>();

function emit(next: SyncState) {
  if (state === next) return;
  state = next;
  for (const listener of listeners) listener();
}

export function reportSyncStart(): void {
  inFlight += 1;
  if (state !== 'offline') emit('syncing');
}

export function reportSyncSuccess(): void {
  inFlight = Math.max(0, inFlight - 1);
  if (inFlight === 0) emit('saved');
}

/** CONFLICT (stale baseUpdatedAt) is distinct from unreachable. */
export function reportSyncFailure(error: unknown): void {
  inFlight = Math.max(0, inFlight - 1);
  const code =
    typeof error === 'object' && error !== null && 'data' in error
      ? (error as { data?: { code?: string } | undefined }).data?.code
      : undefined;
  const message = error instanceof Error ? error.message : String(error ?? '');
  emit(code === 'CONFLICT' || /conflict/i.test(message) ? 'conflict' : 'offline');
}

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => emit('offline'));
  window.addEventListener('online', () => emit(inFlight > 0 ? 'syncing' : 'saved'));
}

export function currentSyncState(): SyncState {
  return state;
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => 'saved' as SyncState,
  );
}
