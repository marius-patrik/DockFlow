import { useSyncExternalStore } from 'react';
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
let pending: PendingSyncConflict | null = null;
const listeners = new Set<() => void>();
function emit(): void {
  for (const listener of listeners) listener();
export function recordPendingSyncConflict(conflict: PendingSyncConflict): void {
  pending = conflict;
  emit();
export function clearPendingSyncConflict(): void {
  if (!pending) return;
  pending = null;
export function pendingSyncConflict(): PendingSyncConflict | null {
  return pending;
export function usePendingSyncConflict(): PendingSyncConflict | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pending,
    () => null,
  );
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling preferences components/panel extraction). Import from
 * '@dockflow/lib/sync-conflict/pending-sync-conflict' in new code. */
export * from '@dockflow/lib/sync-conflict/pending-sync-conflict';
