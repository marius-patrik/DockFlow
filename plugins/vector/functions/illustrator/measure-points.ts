import type { Vec } from './model';
import type { Measurement } from './perspective';

export function measurePoints(p1: Vec, p2: Vec): Measurement {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return {
    distance: Math.hypot(dx, dy),
    dx,
    dy,
    angleDeg: (Math.atan2(-dy, dx) * 180) / Math.PI,
    width: Math.abs(dx),
    height: Math.abs(dy),
  };
}
