import type { Vec } from './model';

export const segmentDistance = (
  p: Vec,
  a: Vec,
  b: Vec,
): { distance: number; point: Vec; t: number } => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
    : 0;
  const point = { x: a.x + dx * t, y: a.y + dy * t };
  return { distance: Math.hypot(p.x - point.x, p.y - point.y), point, t };
};
