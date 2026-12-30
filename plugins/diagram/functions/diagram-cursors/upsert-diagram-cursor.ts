import type { DiagramCursor } from './diagram-cursor';

/**
 * Merge one peer cursor into the visible set: same document only, never
 * self, stale peers (older than `staleMs` at `now`) pruned in the same pass.
 */
export function upsertDiagramCursor(
  cursors: readonly DiagramCursor[],
  next: DiagramCursor,
  options: { selfPeerId: string; documentKey: string; now: number; staleMs: number },
): DiagramCursor[] {
  const kept = cursors.filter(
    (cursor) =>
      cursor.peerId !== next.peerId &&
      cursor.peerId !== options.selfPeerId &&
      cursor.documentKey === options.documentKey &&
      options.now - cursor.updatedAt <= options.staleMs,
  );
  if (
    next.peerId === options.selfPeerId ||
    next.documentKey !== options.documentKey ||
    options.now - next.updatedAt > options.staleMs
  ) {
    return kept;
  }
  return [...kept, next].sort((a, b) => a.peerId.localeCompare(b.peerId));
}

export function pruneDiagramCursors(
  cursors: readonly DiagramCursor[],
  now: number,
  staleMs: number,
): DiagramCursor[] {
  return cursors.filter((cursor) => now - cursor.updatedAt <= staleMs);
}
