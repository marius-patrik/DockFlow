import { listeners, type SyncState, syncStatusState } from './sync-status';

export function emit(next: SyncState) {
  if (syncStatusState.state === next) return;
  syncStatusState.state = next;
  for (const listener of listeners) listener();
}
