import type { EditOp } from './collaboration';

/**
 * Operational transform: rebase `op` so it applies after concurrent `other`
 * (same base revision). Insert/insert ties break by author id then seq so
 * every replica converges to the same order.
 */
export function transformOp(op: EditOp, other: EditOp): EditOp {
  if (other.kind === 'insert') {
    const shift =
      other.pos < op.pos ||
      (other.pos === op.pos &&
        (other.authorId < op.authorId || (other.authorId === op.authorId && other.seq < op.seq)));
    return shift ? { ...op, pos: op.pos + other.text.length } : op;
  }
  // other is a delete of [pos, pos+length)
  const delEnd = other.pos + other.length;
  if (op.pos >= delEnd) return { ...op, pos: op.pos - other.length };
  if (op.pos > other.pos) {
    // Inside the deleted range: collapse to its start; a delete shrinks.
    if (op.kind === 'delete') {
      const overlap = Math.min(op.pos + op.length, delEnd) - op.pos;
      return { ...op, pos: other.pos, length: Math.max(0, op.length - overlap) };
    }
    return { ...op, pos: other.pos };
  }
  if (op.kind === 'delete' && op.pos + op.length > other.pos) {
    const overlap = Math.min(op.pos + op.length, delEnd) - other.pos;
    return { ...op, length: Math.max(0, op.length - overlap) };
  }
  return op;
}
