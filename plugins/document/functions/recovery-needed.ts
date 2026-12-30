import type { RecoverySnapshot } from './backstage';

/** AutoRecover offers restore only when the snapshot is newer than the save. */
export function recoveryNeeded(snapshot: RecoverySnapshot, lastSavedAt: number): boolean {
  return snapshot.savedAt > lastSavedAt && snapshot.content.trim().length > 0;
}
