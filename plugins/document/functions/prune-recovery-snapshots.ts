import type { RecoverySnapshot } from './backstage';

export function pruneRecoverySnapshots(
  list: RecoverySnapshot[],
  now: number,
  maxAgeMs: number,
): RecoverySnapshot[] {
  return list.filter((item) => now - item.savedAt <= maxAgeMs);
}
