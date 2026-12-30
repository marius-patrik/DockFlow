import { flattenSubpath, type Subpath, type Vec } from './model';
import { offsetPolygon } from './offset-polygon';

/** Outline of a stroked path at the given weight (closed polygon per subpath). */
export function outlineStrokeSubpaths(subpaths: Subpath[], weight: number): Subpath[] {
  const half = weight / 2;
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 16);
    if (sp.closed) {
      const outer = offsetPolygon(flat, half);
      const inner = offsetPolygon(flat, -half).reverse();
      return { closed: true, anchors: [...outer, ...inner].map((point) => ({ point })) };
    }
    const side = (sign: number): Vec[] =>
      flat.map((point, i) => {
        const a = flat[Math.max(0, i - 1)] ?? point;
        const b = flat[Math.min(flat.length - 1, i + 1)] ?? point;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        return { x: point.x + sign * (dy / len) * half, y: point.y - sign * (dx / len) * half };
      });
    return {
      closed: true,
      anchors: [...side(1), ...side(-1).reverse()].map((point) => ({ point })),
    };
  });
}
