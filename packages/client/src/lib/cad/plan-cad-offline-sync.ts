import type { CadOfflineOp } from './collaboration';

/**
 * Decide an offline sync: ops made against the current base apply in
 * order; a save whose base is stale conflicts (and blocks later saves,
 * since they were made on top of it), comments always apply.
 */
export function planCadOfflineSync(
  ops: CadOfflineOp[],
  currentUpdatedAt: string,
): { apply: CadOfflineOp[]; conflicts: CadOfflineOp[] } {
  const apply: CadOfflineOp[] = [];
  const conflicts: CadOfflineOp[] = [];
  let saveBlocked = false;
  for (const op of ops) {
    if (op.kind === 'comment') {
      apply.push(op);
    } else if (!saveBlocked && op.baseUpdatedAt === currentUpdatedAt) {
      apply.push(op);
    } else {
      saveBlocked = true;
      conflicts.push(op);
    }
  }
  return { apply, conflicts };
}
