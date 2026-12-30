import type { CadCamBounds, CadCamGeometry } from '../../cad-types';

export function geometryBounds(
  geometry: CadCamGeometry,
  stock: CadCamBounds,
): { minX: number; minY: number; maxX: number; maxY: number } {
  if (geometry.kind === 'rect')
    return {
      minX: geometry.x,
      minY: geometry.y,
      maxX: geometry.x + geometry.width,
      maxY: geometry.y + geometry.height,
    };
  if (geometry.kind === 'circle')
    return {
      minX: geometry.cx - geometry.radius,
      minY: geometry.cy - geometry.radius,
      maxX: geometry.cx + geometry.radius,
      maxY: geometry.cy + geometry.radius,
    };
  const points = geometry.points;
  if (points.length === 0)
    return { minX: stock.min[0], minY: stock.min[1], maxX: stock.max[0], maxY: stock.max[1] };
  return {
    minX: Math.min(...points.map((p) => p[0])),
    minY: Math.min(...points.map((p) => p[1])),
    maxX: Math.max(...points.map((p) => p[0])),
    maxY: Math.max(...points.map((p) => p[1])),
  };
}
