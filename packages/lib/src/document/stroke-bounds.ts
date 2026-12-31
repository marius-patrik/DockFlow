import type { InkBounds, InkStroke } from '@dockflow/lib/document/draw';

export function strokeBounds(stroke: InkStroke): InkBounds {
  const xs = stroke.points.map((p) => p.x);
  const ys = stroke.points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}
