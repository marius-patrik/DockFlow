import type { DiagramCursor } from './diagram-cursor';

/**
 * Merge one peer cursor into the visible set: same document only, never
 * self, stale peers (older than `staleMs` at `now`) pruned in the same pass.
 * Future-dated peers are bounded by the same window: the relay stamps
 * `updatedAt` server-side, but BroadcastChannel peers carry their own
 * clock, and an unbounded future timestamp would never stale-prune.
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
      Math.abs(options.now - cursor.updatedAt) <= options.staleMs,
  );
  if (
    next.peerId === options.selfPeerId ||
    next.documentKey !== options.documentKey ||
    Math.abs(options.now - next.updatedAt) > options.staleMs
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
  return cursors.filter((cursor) => Math.abs(now - cursor.updatedAt) <= staleMs);
}
