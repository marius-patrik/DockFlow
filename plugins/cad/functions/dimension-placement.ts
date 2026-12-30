import type { CadConstraint, CadPointRef, CadSketchEntity } from '../cad-types';
import { entityPoint } from './entity-point';
import { entityRadius } from './entity-radius';
import type { DimensionKind, DimensionPlacement, SketchPoint } from './sketch-dimensions';
import { sub } from './sketch-dimensions-sub';

/**
 * Placement geometry for a dimension at a drag offset: dimension line,
 * extension lines, text anchor/orientation. Radial kinds place a
 * leader from centre to circumference at the offset angle.
 */
export function dimensionPlacement(
  entities: CadSketchEntity[],
  constraint: CadConstraint,
  offset = 10,
  orientation: 'aligned' | 'horizontal' = 'aligned',
): DimensionPlacement | null {
  if (!('value' in constraint)) return null;
  const kind = constraint.kind as DimensionKind;
  const at = (ref: CadPointRef) => {
    const entity = entities[ref.entity];
    return entity ? entityPoint(entity, ref.point) : null;
  };
  if (kind === 'radius' || kind === 'diameter') {
    const entity = entities[(constraint as { entity: number }).entity];
    if (!entity) return null;
    const centre = entityPoint(entity, 'center');
    const radius = entityRadius(entity);
    const angle = (offset * Math.PI) / 180;
    const rim: SketchPoint = [
      centre[0] + radius * Math.cos(angle),
      centre[1] + radius * Math.sin(angle),
    ];
    const opposite: SketchPoint = [
      centre[0] - radius * Math.cos(angle),
      centre[1] - radius * Math.sin(angle),
    ];
    const line: [SketchPoint, SketchPoint] = kind === 'diameter' ? [opposite, rim] : [centre, rim];
    return {
      id: constraint.id,
      kind,
      line,
      extensions: [],
      textAnchor: [(line[0][0] + line[1][0]) / 2, (line[0][1] + line[1][1]) / 2],
      textAngleDeg: orientation === 'horizontal' ? 0 : offset,
      leaderOrientation: 'radial',
    };
  }
  let a: SketchPoint | null = null;
  let b: SketchPoint | null = null;
  if (kind === 'length') {
    const entity = entities[(constraint as { entity: number }).entity];
    if (entity?.type !== 'line') return null;
    a = [entity.x1, entity.y1];
    b = [entity.x2, entity.y2];
  } else if (kind === 'angle') {
    const ea = entities[(constraint as { a: number }).a];
    const eb = entities[(constraint as { b: number }).b];
    if (!ea || !eb) return null;
    a = entityPoint(ea, 'start');
    b = entityPoint(eb, 'start');
  } else if (kind === 'pointLineDistance') {
    const c = constraint as Extract<CadConstraint, { kind: 'pointLineDistance' }>;
    a = at(c.point);
    const entity = entities[c.entity];
    if (!a || entity?.type !== 'line') return null;
    const d = sub([entity.x2, entity.y2], [entity.x1, entity.y1]);
    const length2 = d[0] ** 2 + d[1] ** 2 || 1;
    const t = ((a[0] - entity.x1) * d[0] + (a[1] - entity.y1) * d[1]) / length2;
    b = [entity.x1 + d[0] * t, entity.y1 + d[1] * t];
  } else {
    const c = constraint as Extract<CadConstraint, { kind: 'distance' }>;
    a = at(c.a);
    b = at(c.b);
  }
  if (!a || !b) return null;
  const d = sub(b, a);
  const length = Math.hypot(d[0], d[1]) || 1;
  const normal: SketchPoint = [-d[1] / length, d[0] / length];
  const shift: SketchPoint =
    kind === 'distanceX'
      ? [0, offset]
      : kind === 'distanceY'
        ? [offset, 0]
        : [normal[0] * offset, normal[1] * offset];
  const lineA: SketchPoint = [a[0] + shift[0], a[1] + shift[1]];
  const lineB: SketchPoint = [b[0] + shift[0], b[1] + shift[1]];
  return {
    id: constraint.id,
    kind,
    line: [lineA, lineB],
    extensions: [
      [a, lineA],
      [b, lineB],
    ],
    textAnchor: [(lineA[0] + lineB[0]) / 2, (lineA[1] + lineB[1]) / 2],
    textAngleDeg: orientation === 'horizontal' ? 0 : (Math.atan2(d[1], d[0]) * 180) / Math.PI,
    leaderOrientation: orientation,
  };
}
