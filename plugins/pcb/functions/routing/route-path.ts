import type { CornerMode, Point } from './routing-types';
import { samePoint } from './same-point';

/** Route points for a corner mode. `horizontalFirst` picks the 90° elbow. */
export function routePath(
  start: Point,
  end: Point,
  mode: CornerMode = '45',
  horizontalFirst = true,
): Point[] {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (dx === 0 || dy === 0 || mode === 'free') return [start, end];
  if (mode === '90') {
    return horizontalFirst
      ? [start, [end[0], start[1]] as Point, end]
      : [start, [start[0], end[1]] as Point, end];
  }
  if (Math.abs(dx) === Math.abs(dy)) return [start, end];
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const corner: Point = horizontalFirst
    ? [end[0] - Math.sign(dx) * diagonal, start[1] + Math.sign(dy) * diagonal]
    : [start[0] + Math.sign(dx) * diagonal, start[1] + Math.sign(dy) * diagonal];
  // horizontalFirst=false is the classic diagonal-first KiCad corner.
  return horizontalFirst
    ? [start, [corner[0], start[1]] as Point, corner, end].filter(
        (point, i, all) => i === 0 || !samePoint(point, all[i - 1] as Point),
      )
    : [start, corner, end];
}
