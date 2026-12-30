import type { Board } from './board';
import type { Measurement } from './board-navigation';
import { snapPoint } from './snap-point';

export function measure(
  board: Board,
  from: [number, number],
  to: [number, number],
  options: { gridMm?: number; thresholdMm?: number; snap?: boolean } = {},
): Measurement {
  const a =
    options.snap === false ? { point: from, snappedTo: null } : snapPoint(board, from, options);
  const b = options.snap === false ? { point: to, snappedTo: null } : snapPoint(board, to, options);
  const dx = b.point[0] - a.point[0];
  const dy = b.point[1] - a.point[1];
  return {
    from: a,
    to: b,
    distance: Math.hypot(dx, dy),
    dx,
    dy,
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}
