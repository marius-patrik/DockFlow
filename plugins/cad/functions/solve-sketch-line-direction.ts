import type { SketchView, Vec } from './solve-sketch';
import { entityPoints } from './solve-sketch-entity-points';
import { norm } from './solve-sketch-norm';
import { sub } from './solve-sketch-sub';

export function lineDirection(view: SketchView, index: number): Vec {
  const { start, end } = entityPoints(view, index);
  const d = sub(end, start);
  const length = norm(d) || 1;
  return [d[0] / length, d[1] / length];
}
