import type { CadConstraint } from '../cad-types';
import type { SketchView, Vec } from './solve-sketch';
import { cross } from './solve-sketch-cross';
import { dot } from './solve-sketch-dot';
import { entityPoints } from './solve-sketch-entity-points';
import { entitySize } from './solve-sketch-entity-size';
import { lineDirection } from './solve-sketch-line-direction';
import { measure } from './solve-sketch-measure';
import { norm } from './solve-sketch-norm';
import { pointOf } from './solve-sketch-point-of';
import { signedDistanceToLine } from './solve-sketch-signed-distance-to-line';
import { sub } from './solve-sketch-sub';

/** Residual rows for one constraint; zero means satisfied. Units are mm. */
export function residuals(view: SketchView, constraint: CadConstraint): number[] {
  switch (constraint.kind) {
    case 'coincident': {
      const d = sub(pointOf(view, constraint.a), pointOf(view, constraint.b));
      return [d[0], d[1]];
    }
    case 'pointOnObject': {
      const point = pointOf(view, constraint.point);
      const target = view.entities[constraint.entity];
      if (target?.type === 'line') return [signedDistanceToLine(view, point, constraint.entity)];
      const { center, radius } = entityPoints(view, constraint.entity);
      return [norm(sub(point, center)) - radius];
    }
    case 'collinear': {
      const dirA = lineDirection(view, constraint.a);
      const dirB = lineDirection(view, constraint.b);
      const startB = entityPoints(view, constraint.b).start;
      return [
        cross(dirA, dirB) * entitySize(view, constraint.b),
        signedDistanceToLine(view, startB, constraint.a),
      ];
    }
    case 'concentric': {
      const d = sub(
        entityPoints(view, constraint.a).center,
        entityPoints(view, constraint.b).center,
      );
      return [d[0], d[1]];
    }
    case 'midpoint': {
      const d = sub(pointOf(view, constraint.point), entityPoints(view, constraint.entity).mid);
      return [d[0], d[1]];
    }
    case 'tangent': {
      const a = view.entities[constraint.a];
      const b = view.entities[constraint.b];
      if (a?.type === 'line' && b?.type === 'line') {
        return [cross(lineDirection(view, constraint.a), lineDirection(view, constraint.b)) * 10];
      }
      if (a?.type === 'line' || b?.type === 'line') {
        const line = a?.type === 'line' ? constraint.a : constraint.b;
        const curve = a?.type === 'line' ? constraint.b : constraint.a;
        const { center, radius } = entityPoints(view, curve);
        return [Math.abs(signedDistanceToLine(view, center, line)) - radius];
      }
      const pa = entityPoints(view, constraint.a);
      const pb = entityPoints(view, constraint.b);
      return [norm(sub(pa.center, pb.center)) - (pa.radius + pb.radius)];
    }
    case 'equal':
      return [entitySize(view, constraint.a) - entitySize(view, constraint.b)];
    case 'parallel':
      return [
        cross(lineDirection(view, constraint.a), lineDirection(view, constraint.b)) *
          Math.min(entitySize(view, constraint.a), entitySize(view, constraint.b)),
      ];
    case 'perpendicular':
      return [
        dot(lineDirection(view, constraint.a), lineDirection(view, constraint.b)) *
          Math.min(entitySize(view, constraint.a), entitySize(view, constraint.b)),
      ];
    case 'horizontal': {
      const { start, end } = entityPoints(view, constraint.entity);
      return [end[1] - start[1]];
    }
    case 'vertical': {
      const { start, end } = entityPoints(view, constraint.entity);
      return [end[0] - start[0]];
    }
    case 'fix': {
      const point = pointOf(view, constraint.point);
      return [point[0] - constraint.x, point[1] - constraint.y];
    }
    case 'symmetry': {
      const a = pointOf(view, constraint.a);
      const b = pointOf(view, constraint.b);
      const midpoint: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return [
        signedDistanceToLine(view, midpoint, constraint.axis),
        dot(sub(b, a), lineDirection(view, constraint.axis)),
      ];
    }
    case 'angle':
      return [(((measure(view, constraint) - constraint.value) * Math.PI) / 180) * 10];
    default:
      return [measure(view, constraint) - (constraint as { value: number }).value];
  }
}
