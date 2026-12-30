import type { Segment, Vec2 } from './drawing-types';

export function clipSegmentToCircle(
  segment: Segment,
  centre: Vec2,
  radius: number,
): Segment | null {
  const d: Vec2 = [segment.b[0] - segment.a[0], segment.b[1] - segment.a[1]];
  const f: Vec2 = [segment.a[0] - centre[0], segment.a[1] - centre[1]];
  const a = d[0] * d[0] + d[1] * d[1];
  if (a < 1e-12) return Math.hypot(f[0], f[1]) <= radius ? segment : null;
  const b = 2 * (f[0] * d[0] + f[1] * d[1]);
  const c = f[0] * f[0] + f[1] * f[1] - radius * radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const t0 = Math.max(0, (-b - root) / (2 * a));
  const t1 = Math.min(1, (-b + root) / (2 * a));
  if (t0 > t1) return null;
  return {
    ...segment,
    a: [segment.a[0] + d[0] * t0, segment.a[1] + d[1] * t0],
    b: [segment.a[0] + d[0] * t1, segment.a[1] + d[1] * t1],
  };
}
