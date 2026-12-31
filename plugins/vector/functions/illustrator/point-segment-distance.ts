import type { Vec } from './model';

export function pointSegmentDistance(point: Vec, a: Vec, b: Vec): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t =
    len2 === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
  return { d: Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)), t };
}
