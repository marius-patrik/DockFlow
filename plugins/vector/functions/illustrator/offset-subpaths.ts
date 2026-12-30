import { flattenSubpath, type Subpath } from './model';
import { offsetPolygon } from './offset-polygon';

export function offsetSubpaths(subpaths: Subpath[], offset: number): Subpath[] {
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 16);
    if (!sp.closed) {
      return {
        closed: false,
        anchors: flat.map((point, i) => {
          const a = flat[Math.max(0, i - 1)] ?? point;
          const b = flat[Math.min(flat.length - 1, i + 1)] ?? point;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          return { point: { x: point.x + (dy / len) * offset, y: point.y - (dx / len) * offset } };
        }),
      };
    }
    return { closed: true, anchors: offsetPolygon(flat, offset).map((point) => ({ point })) };
  });
}
