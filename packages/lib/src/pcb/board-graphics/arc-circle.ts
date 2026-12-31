import type { Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';

/** Circle through three points; null when collinear. */
export function arcCircle(start: Point, mid: Point, end: Point) {
  const d =
    2 *
    (start[0] * (mid[1] - end[1]) + mid[0] * (end[1] - start[1]) + end[0] * (start[1] - mid[1]));
  if (Math.abs(d) < 1e-9) return null;
  const sq = (p: Point) => p[0] * p[0] + p[1] * p[1];
  const centre: Point = [
    (sq(start) * (mid[1] - end[1]) +
      sq(mid) * (end[1] - start[1]) +
      sq(end) * (start[1] - mid[1])) /
      d,
    (sq(start) * (end[0] - mid[0]) +
      sq(mid) * (start[0] - end[0]) +
      sq(end) * (mid[0] - start[0])) /
      d,
  ];
  return { centre, radius: Math.hypot(start[0] - centre[0], start[1] - centre[1]) };
}
