import type { CadCamGeometry } from '../../cad-types';
import type { Pt } from './cam-catalogue';
import { ccw } from './ccw';

export function geometryPolygon(geometry: CadCamGeometry): Pt[] | null {
  if (geometry.kind === 'rect') {
    const { x, y, width, height } = geometry;
    return ccw([
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ]);
  }
  if (geometry.kind === 'polygon') return geometry.points.length >= 3 ? ccw(geometry.points) : null;
  if (geometry.kind === 'circle') {
    const points: Pt[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      points.push([
        geometry.cx + Math.cos(a) * geometry.radius,
        geometry.cy + Math.sin(a) * geometry.radius,
      ]);
    }
    return points;
  }
  return null;
}
