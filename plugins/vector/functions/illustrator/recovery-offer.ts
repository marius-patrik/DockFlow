import type { RecoverySnapshot } from './lifecycle';

/** A snapshot newer than the last explicit save is offered for restore. */
export function recoveryOffer(
  snapshot: RecoverySnapshot | null,
  lastSavedAt: number,
): RecoverySnapshot | null {
  return snapshot && snapshot.savedAt > lastSavedAt ? snapshot : null;
}
