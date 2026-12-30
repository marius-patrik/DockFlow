import type { CadConstraint, CadPointRef, CadSketchEntity } from '../cad-types';
import { entityPoint } from './entity-point';
import { entityRadius } from './entity-radius';
import { dist } from './sketch-dimensions-dist';
import { sub } from './sketch-dimensions-sub';

function lineAngleDeg(entity: CadSketchEntity): number {
  if (entity.type !== 'line') return 0;
  return (Math.atan2(entity.y2 - entity.y1, entity.x2 - entity.x1) * 180) / Math.PI;
}

/** Live measured value of a dimension constraint; null if not a dimension. */
export function measureConstraint(
  entities: CadSketchEntity[],
  constraint: CadConstraint,
): number | null {
  const at = (ref: CadPointRef) => {
    const entity = entities[ref.entity];
    return entity ? entityPoint(entity, ref.point) : null;
  };
  switch (constraint.kind) {
    case 'distance': {
      const a = at(constraint.a);
      const b = at(constraint.b);
      return a && b ? dist(a, b) : null;
    }
    case 'distanceX': {
      const a = at(constraint.a);
      const b = at(constraint.b);
      return a && b ? b[0] - a[0] : null;
    }
    case 'distanceY': {
      const a = at(constraint.a);
      const b = at(constraint.b);
      return a && b ? b[1] - a[1] : null;
    }
    case 'length': {
      const entity = entities[constraint.entity];
      return entity?.type === 'line'
        ? Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1)
        : null;
    }
    case 'radius': {
      const entity = entities[constraint.entity];
      return entity ? entityRadius(entity) : null;
    }
    case 'diameter': {
      const entity = entities[constraint.entity];
      return entity ? entityRadius(entity) * 2 : null;
    }
    case 'angle': {
      const a = entities[constraint.a];
      const b = entities[constraint.b];
      if (!a || !b) return null;
      let diff = Math.abs(lineAngleDeg(b) - lineAngleDeg(a)) % 180;
      if (diff > 90) diff = 180 - diff;
      return diff;
    }
    case 'pointLineDistance': {
      const point = at(constraint.point);
      const entity = entities[constraint.entity];
      if (!point || entity?.type !== 'line') return null;
      const d = sub([entity.x2, entity.y2], [entity.x1, entity.y1]);
      const length = Math.hypot(d[0], d[1]) || 1;
      return Math.abs((d[0] * (point[1] - entity.y1) - d[1] * (point[0] - entity.x1)) / length);
    }
    default:
      return null;
  }
}
