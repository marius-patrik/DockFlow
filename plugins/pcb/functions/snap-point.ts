import type { Board } from './board';
import { boardItems } from './board-items';
import type { SnapResult } from './board-navigation';

/** Snap to nearest pad/track-end/via centre within threshold, else grid. */
export function snapPoint(
  board: Board,
  point: [number, number],
  options: { gridMm?: number; thresholdMm?: number } = {},
): SnapResult {
  const threshold = options.thresholdMm ?? 1;
  let best: { point: [number, number]; label: string; dist: number } | null = null;
  const consider = (candidate: [number, number], label: string) => {
    const dist = Math.hypot(candidate[0] - point[0], candidate[1] - point[1]);
    if (dist <= threshold && (!best || dist < best.dist)) best = { point: candidate, label, dist };
  };
  for (const item of boardItems(board)) {
    if (item.kind === 'pad' || item.kind === 'via') consider(item.centre, item.label);
  }
  for (const track of board.tracks) {
    consider(track.start, 'track end');
    consider(track.end, 'track end');
  }
  if (best)
    return {
      point: (best as { point: [number, number] }).point,
      snappedTo: (best as { label: string }).label,
    };
  const grid = options.gridMm ?? 0;
  if (grid > 0) {
    return {
      point: [Math.round(point[0] / grid) * grid, Math.round(point[1] / grid) * grid],
      snappedTo: `grid ${grid}mm`,
    };
  }
  return { point, snappedTo: null };
}
