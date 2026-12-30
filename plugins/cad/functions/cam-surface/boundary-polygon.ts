import type { CadCamBounds, CadCamGeometry } from '../../cad-types';
import type { Pt } from './cam-surface-model';
import { geometryBounds } from './geometry-bounds';

export function boundaryPolygon(geometry: CadCamGeometry, stock: CadCamBounds): Pt[] {
  if (geometry.kind === 'polygon') return geometry.points;
  const b = geometryBounds(geometry, stock);
  if (geometry.kind === 'circle') {
    const points: Pt[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      points.push([
        geometry.cx + Math.cos(a) * geometry.radius,
        geometry.cy + Math.sin(a) * geometry.radius,
      ]);
    }
    return points;
  }
  return [
    [b.minX, b.minY],
    [b.maxX, b.minY],
    [b.maxX, b.maxY],
    [b.minX, b.maxY],
  ];
}
