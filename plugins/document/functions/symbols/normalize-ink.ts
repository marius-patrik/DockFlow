import type { InkPoint } from './equation-and-ink';

export function normalizeInk(points: InkPoint[]): InkPoint[] {
  if (!points.length) return points;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const scale = Math.max(width, height) || 1;
  const cx = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const cy = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  return points.map((point) => ({ x: (point.x - cx) / scale, y: (point.y - cy) / scale }));
}
