import type { SketchView } from './solve-sketch';
import { entityPoints } from './solve-sketch-entity-points';
import { norm } from './solve-sketch-norm';
import { sub } from './solve-sketch-sub';

export function entitySize(view: SketchView, index: number): number {
  const entity = view.entities[index]!;
  const points = entityPoints(view, index);
  return entity?.type === 'line' ? norm(sub(points.end, points.start)) : points.radius;
}
