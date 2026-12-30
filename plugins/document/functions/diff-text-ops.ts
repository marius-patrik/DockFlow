import type { EditOp } from './collaboration';

/** Plain-text diff -> at most one delete + one insert op (common affixes). */
export function diffTextOps(
  before: string,
  after: string,
  authorId: string,
  seq: number,
): EditOp[] {
  if (before === after) return [];
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) {
    start += 1;
  }
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore -= 1;
    endAfter -= 1;
  }
  const ops: EditOp[] = [];
  if (endBefore > start) {
    ops.push({ kind: 'delete', authorId, seq, pos: start, length: endBefore - start });
  }
  const inserted = after.slice(start, endAfter);
  if (inserted) {
    ops.push({ kind: 'insert', authorId, seq: seq + ops.length, pos: start, text: inserted });
  }
  return ops;
}
