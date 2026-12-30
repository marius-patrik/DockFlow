import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';

export function inkBounds(points: InkPoint[]): { x: number; y: number; w: number; h: number } {
  if (!points.length) return { x: 0, y: 0, w: 0.1, h: 0.1 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(0.05, Math.max(...xs) - x), h: Math.max(0.05, Math.max(...ys) - y) };
}
