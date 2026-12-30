import { pendingState } from './pending-sync-conflict';
import { emit } from './pending-sync-conflict-emit';

export function clearPendingSyncConflict(): void {
  if (!pendingState.current) return;
  pendingState.current = null;
  emit();
}
