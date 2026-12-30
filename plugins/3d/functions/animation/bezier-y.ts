import type { BlenderKeyframe } from '../scene-types';
import { clamp } from './clamp';

export function bezierY(a: BlenderKeyframe, b: BlenderKeyframe, frame: number): number {
  // Solve cubic x(t)=frame (Newton + bisection fallback), return y(t).
  const x0 = a.frame,
    x1 = a.handleRight[0],
    x2 = b.handleLeft[0],
    x3 = b.frame;
  const y0 = a.value,
    y1 = a.handleRight[1],
    y2 = b.handleLeft[1],
    y3 = b.value;
  const cubic = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
  let lo = 0,
    hi = 1,
    t = clamp((frame - x0) / Math.max(1e-9, x3 - x0), 0, 1);
  for (let i = 0; i < 32; i += 1) {
    const x = cubic(x0, x1, x2, x3, t);
    if (Math.abs(x - frame) < 1e-7) break;
    if (x < frame) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return cubic(y0, y1, y2, y3, t);
}
