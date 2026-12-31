import type { DocumentDrawing } from '@dockflow/lib/document/draw';

/** Lasso select: ids of strokes with any point inside the polygon. */
export function lassoSelect(
  drawing: DocumentDrawing,
  polygon: { x: number; y: number }[],
): string[] {
  if (polygon.length < 3) return [];
  const inside = (p: { x: number; y: number }) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i]!;
      const b = polygon[j]!;
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
        hit = !hit;
      }
    }
    return hit;
  };
  return drawing.strokes.filter((s) => s.points.some(inside)).map((s) => s.id);
}
