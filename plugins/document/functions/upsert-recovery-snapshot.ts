import type { RecoverySnapshot } from './backstage';

export function upsertRecoverySnapshot(
  list: RecoverySnapshot[],
  snapshot: RecoverySnapshot,
  cap = 10,
): RecoverySnapshot[] {
  return [snapshot, ...list.filter((item) => item.id !== snapshot.id)]
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, Math.max(1, cap));
}
