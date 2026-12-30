import type { SettingsConflictEntry } from './diff-settings-records';

/**
 * A settings/layout sync conflict waiting for the user's choice. The local
 * copy stays in effect and on disk until they choose; nothing is
 * overwritten on either side while this is pending. The sync-status
 * element renders the choice dialog from this record.
 */
export interface PendingSyncConflict {
  kind: 'settings' | 'layout';
  local: Record<string, unknown>;
  server: Record<string, unknown>;
  serverUpdatedAt: string;
  /** Server record version at conflict time (§10), when known. */
  serverVersion?: number | null;
  entries: SettingsConflictEntry[];
}

export const pendingState: { current: PendingSyncConflict | null } = { current: null };

export const listeners = new Set<() => void>();

export function pendingSyncConflict(): PendingSyncConflict | null {
  return pendingState.current;
}
