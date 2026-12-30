import type { CadConstraint } from '../cad-types';
import type { SketchView } from './solve-sketch';
import { dot } from './solve-sketch-dot';
import { entityPoints } from './solve-sketch-entity-points';
import { entitySize } from './solve-sketch-entity-size';
import { lineDirection } from './solve-sketch-line-direction';
import { norm } from './solve-sketch-norm';
import { pointOf } from './solve-sketch-point-of';
import { signedDistanceToLine } from './solve-sketch-signed-distance-to-line';
import { sub } from './solve-sketch-sub';

export function measure(view: SketchView, constraint: CadConstraint): number {
  switch (constraint.kind) {
    case 'distance':
      return norm(sub(pointOf(view, constraint.b), pointOf(view, constraint.a)));
    case 'distanceX':
      return pointOf(view, constraint.b)[0] - pointOf(view, constraint.a)[0];
    case 'distanceY':
      return pointOf(view, constraint.b)[1] - pointOf(view, constraint.a)[1];
    case 'length':
      return entitySize(view, constraint.entity);
    case 'radius':
      return entityPoints(view, constraint.entity).radius;
    case 'diameter':
      return 2 * entityPoints(view, constraint.entity).radius;
    case 'angle': {
      const cos = Math.max(
        -1,
        Math.min(1, dot(lineDirection(view, constraint.a), lineDirection(view, constraint.b))),
      );
      return (Math.acos(cos) * 180) / Math.PI;
    }
    case 'pointLineDistance':
      return Math.abs(
        signedDistanceToLine(view, pointOf(view, constraint.point), constraint.entity),
      );
    default:
      return 0;
  }
}
