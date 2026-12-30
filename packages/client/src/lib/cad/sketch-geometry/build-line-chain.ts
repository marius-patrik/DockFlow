import type { CadSketchEntity } from '../../cad-types';
import { line } from './line';
import type { SketchPoint } from './part-01';

export const buildLineChain = (points: SketchPoint[], close = false): CadSketchEntity[] => {
  const pts = close && points.length > 2 ? [...points, points[0] as SketchPoint] : points;
  return pts.slice(1).map((p, i) => line(pts[i] as SketchPoint, p));
};
