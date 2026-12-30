import { type SyncState, syncStatusState } from './sync-status';

export function currentSyncState(): SyncState {
  return syncStatusState.state;
}
