import type { CadSketchEntity } from '../../cad-types';
import { add } from './add';
import { buildLineChain } from './build-line-chain';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';

/** Spline sampled to line segments (explicit resolution). */
export function buildSpline(
  mode: 'control' | 'fit',
  points: SketchPoint[],
  segmentsPerSpan = 8,
): CadSketchEntity[] {
  if (points.length < 2) return [];
  const sampled: SketchPoint[] = [];
  if (mode === 'control') {
    // Bézier over all control points (de Casteljau)
    const total = segmentsPerSpan * (points.length - 1);
    for (let i = 0; i <= total; i++) {
      let pts = points.map((p) => [...p] as SketchPoint);
      const t = i / total;
      while (pts.length > 1) {
        pts = pts.slice(1).map((p, j) => add(scalePt(pts[j] as SketchPoint, 1 - t), scalePt(p, t)));
      }
      sampled.push(pts[0] as SketchPoint);
    }
  } else {
    // Catmull-Rom through fit points, endpoints duplicated
    const ext = [points[0] as SketchPoint, ...points, points[points.length - 1] as SketchPoint];
    for (let s = 0; s < points.length - 1; s++) {
      const [p0, p1, p2, p3] = [ext[s]!, ext[s + 1]!, ext[s + 2]!, ext[s + 3]!];
      for (let i = 0; i < segmentsPerSpan; i++) {
        const t = i / segmentsPerSpan;
        const t2 = t * t;
        const t3 = t2 * t;
        sampled.push([
          0.5 *
            (2 * p1[0] +
              (-p0[0] + p2[0]) * t +
              (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
              (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 *
            (2 * p1[1] +
              (-p0[1] + p2[1]) * t +
              (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
              (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    sampled.push(points[points.length - 1] as SketchPoint);
  }
  return buildLineChain(sampled);
}
