import { syncStatusState } from './sync-status';
import { emit } from './sync-status-emit';

export function reportSyncStart(): void {
  syncStatusState.inFlight += 1;
  if (syncStatusState.state !== 'offline') emit('syncing');
}
