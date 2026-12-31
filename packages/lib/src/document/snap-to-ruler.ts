import type { InkPoint } from '@dockflow/lib/document/draw';

/** Ruler: project points onto the ruler line through the first point. */
export function snapToRuler(points: InkPoint[], angleDeg: number): InkPoint[] {
  if (points.length === 0) return points;
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const origin = points[0]!;
  return points.map((p) => {
    const along = (p.x - origin.x) * ux + (p.y - origin.y) * uy;
    return { ...p, x: origin.x + along * ux, y: origin.y + along * uy };
  });
}
