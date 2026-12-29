import type { Direction, WindowRect } from './window-types';

/**
 * Index of the window nearest to `from` in `direction`, or -1. Scoring:
 * candidate centre must lie in the direction half-plane; score is
 * primary-axis distance + 2x cross-axis offset, so aligned neighbours
 * win over nearer diagonal ones (standard WM focus behaviour).
 */
export function directionalNeighbor(
  rects: Array<WindowRect | null>,
  from: number,
  direction: Direction,
): number {
  const origin = rects[from];
  if (!origin) return -1;
  const ox = origin.x + origin.width / 2;
  const oy = origin.y + origin.height / 2;
  let best = -1;
  let bestScore = Number.POSITIVE_INFINITY;
  rects.forEach((rect, index) => {
    if (index === from || !rect) return;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const dx = cx - ox;
    const dy = cy - oy;
    const primary =
      direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy;
    if (primary <= 1) return;
    const cross = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + cross * 2;
    if (score < bestScore) {
      bestScore = score;
      best = index;
    }
  });
  return best;
}
