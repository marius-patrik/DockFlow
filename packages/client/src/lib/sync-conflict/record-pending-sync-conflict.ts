import { type PendingSyncConflict, pendingState } from './pending-sync-conflict';
import { emit } from './pending-sync-conflict-emit';

export function recordPendingSyncConflict(conflict: PendingSyncConflict): void {
  pendingState.current = conflict;
  emit();
}
