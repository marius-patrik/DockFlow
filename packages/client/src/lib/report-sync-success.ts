import { syncStatusState } from './sync-status';
import { emit } from './sync-status-emit';

export function reportSyncSuccess(): void {
  syncStatusState.inFlight = Math.max(0, syncStatusState.inFlight - 1);
  if (syncStatusState.inFlight === 0) emit('saved');
}
