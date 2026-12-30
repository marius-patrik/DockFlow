import type { EditOp, OfflineQueue } from './collaboration';
import { transformAgainst } from './transform-against';

/**
 * Merge on reconnect: queued ops transform over everything that landed
 * while offline; ops that collapse to no-ops surface as conflicts instead
 * of silently diverging.
 */
export function mergeOfflineQueue(
  queue: OfflineQueue,
  landedWhileOffline: EditOp[],
): { merged: EditOp[]; conflicts: EditOp[] } {
  const merged: EditOp[] = [];
  const conflicts: EditOp[] = [];
  for (const op of queue.ops) {
    const rebased = transformAgainst(op, [...landedWhileOffline, ...merged]);
    if (rebased.kind === 'delete' && rebased.length === 0) conflicts.push(op);
    else if (rebased.kind === 'insert' && rebased.text.length === 0) conflicts.push(op);
    else merged.push(rebased);
  }
  return { merged, conflicts };
}
