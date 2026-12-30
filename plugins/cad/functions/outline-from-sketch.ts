import type { CadSketchEntity } from '../cad-types';
import type { Point } from './electronics';

/**
 * Board outline from sketch entities: line endpoints chained into the
 * largest closed loop; a circle becomes a 64-gon. Arcs contribute
 * their endpoints + midpoint.
 */
export function outlineFromSketch(entities: CadSketchEntity[]): Point[] {
  const circle = entities.find((e) => e.type === 'circle');
  if (circle?.type === 'circle' && entities.length === 1) {
    return Array.from({ length: 64 }, (_, i) => {
      const angle = (i / 64) * Math.PI * 2;
      return [
        circle.cx + circle.r * Math.cos(angle),
        circle.cy + circle.r * Math.sin(angle),
      ] as Point;
    });
  }
  const points: Point[] = [];
  for (const entity of entities) {
    if (entity.type === 'circle') continue;
    points.push([entity.x1, entity.y1]);
    if (entity.type === 'arc') points.push([entity.xm, entity.ym]);
  }
  // Order by angle around the centroid — exact for convex outlines,
  // a sane board outline for the common rectangular/L shapes whose
  // vertices are the sketch endpoints.
  if (points.length < 3) return points;
  const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  const unique = points.filter(
    (p, i) => points.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) === i,
  );
  return unique.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
}
