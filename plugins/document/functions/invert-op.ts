import type { EditOp } from './collaboration';

/** Inverse op for undo; insert inverse needs the inserted text length. */
export function invertOp(op: EditOp, deletedText = ''): EditOp {
  if (op.kind === 'insert') {
    return {
      kind: 'delete',
      authorId: op.authorId,
      seq: op.seq,
      pos: op.pos,
      length: op.text.length,
    };
  }
  return { kind: 'insert', authorId: op.authorId, seq: op.seq, pos: op.pos, text: deletedText };
}
