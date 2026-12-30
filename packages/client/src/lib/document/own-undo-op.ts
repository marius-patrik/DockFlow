import type { EditOp } from './collaboration';
import { invertOp } from './invert-op';
import { transformAgainst } from './transform-against';

/**
 * Undo isolated to own changes: the next undoable op is the author's most
 * recent op, transformed over everyone else's later ops; other authors'
 * work is never reverted.
 */
export function ownUndoOp(history: EditOp[], authorId: string): EditOp | null {
  const index = history.map((op) => op.authorId).lastIndexOf(authorId);
  if (index < 0) return null;
  const own = history[index] as EditOp;
  const later = history.slice(index + 1).filter((op) => op.authorId !== authorId);
  return transformAgainst(invertOp(own), later);
}
