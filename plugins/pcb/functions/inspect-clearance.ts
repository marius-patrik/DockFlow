import type { Board } from './board';
import { boardItems } from './board-items';
import type { BoardItemKind, Bounds } from './board-navigation';

const boundsGap = (a: Bounds, b: Bounds) => {
  const dx = Math.max(b.minX - a.maxX, a.minX - b.maxX, 0);
  const dy = Math.max(b.minY - a.maxY, a.minY - b.maxY, 0);
  return Math.hypot(dx, dy);
};

/**
 * Bounds-based clearance from an item to the nearest other-net item.
 * Zones are excluded: their outline bounds contain the board, so a
 * bounds gap would always read 0 — zone clearance is DRC's job.
 */
export function inspectClearance(
  board: Board,
  uuid: string,
): {
  uuid: string;
  nearest: { uuid: string; label: string; kind: BoardItemKind; gapMm: number } | null;
} {
  const items = boardItems(board);
  const self = items.find((i) => i.uuid === uuid);
  if (!self) return { uuid, nearest: null };
  let nearest: { uuid: string; label: string; kind: BoardItemKind; gapMm: number } | null = null;
  for (const item of items) {
    if (item.uuid === uuid) continue;
    if (self.netId !== undefined && item.netId === self.netId) continue;
    if (item.uuid.startsWith(`${uuid}:pad:`)) continue;
    if (uuid.startsWith(`${item.uuid}:pad:`)) continue;
    if (item.kind === 'zone') continue;
    const gapMm = boundsGap(self.bounds, item.bounds);
    if (!nearest || gapMm < nearest.gapMm) {
      nearest = { uuid: item.uuid, label: item.label, kind: item.kind, gapMm };
    }
  }
  return { uuid, nearest };
}
