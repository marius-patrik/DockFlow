import { syncStatusState } from './sync-status';
import { emit } from './sync-status-emit';

/** CONFLICT (stale baseUpdatedAt) is distinct from unreachable. */
export function reportSyncFailure(error: unknown): void {
  syncStatusState.inFlight = Math.max(0, syncStatusState.inFlight - 1);
  const code =
    typeof error === 'object' && error !== null && 'data' in error
      ? (error as { data?: { code?: string } | undefined }).data?.code
      : undefined;
  const message = error instanceof Error ? error.message : String(error ?? '');
  emit(code === 'CONFLICT' || /conflict/i.test(message) ? 'conflict' : 'offline');
}
