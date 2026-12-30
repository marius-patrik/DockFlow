import type { DiagramCursor } from './diagram-cursor';

export function pruneDiagramCursors(
  cursors: readonly DiagramCursor[],
  now: number,
  staleMs: number,
): DiagramCursor[] {
  return cursors.filter((cursor) => Math.abs(now - cursor.updatedAt) <= staleMs);
}
