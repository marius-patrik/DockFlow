import type { AgentCursors } from './agent-seq';

/** Read cursor only moves forward and never past the last allocated seq. */
export function clampReadSeq(requested: number, cursors: AgentCursors): number {
  return Math.min(Math.max(requested, cursors.lastReadSeq), cursors.lastSeq);
}
