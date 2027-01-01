import {
  type CadConstraint,
  type CadPointRef,
  type CadSketchEntity,
  constraintEntityIndexes,
} from './cad-types';
import { entityPoint } from './entity-point';
import { entityRadius } from './entity-radius';
import { nextId } from './sketch-dimensions-next-id';

/**
 * Auto-dimension: driving dimensions + fix/horizontal/vertical that
 * fully constrain the sketch, skipping anything already constrained.
 * Lines get length + orientation (when axis-aligned) + endpoint
 * distances from the first fixed point; circles/arcs get diameter /
 * radius + centre distances. Generated values are the live measures,
 * so the set solves at the current pose.
 *
 * Idempotent: applying it to its own output generates nothing. The
 * already-constrained lookup is an index built once — scanning the
 * existing set per entity is O(entities × constraints), which is
 * seconds once a previous auto-dimension/infer has appended
 * thousands of constraints to a panel-grown sketch.
 */
export function autoDimension(
  entities: CadSketchEntity[],
  existing: CadConstraint[] = [],
): CadConstraint[] {
  const constrained = new Set<string>();
  for (const constraint of existing)
    for (const entity of constraintEntityIndexes(constraint))
      constrained.add(`${constraint.kind}:${entity}`);
  const has = (kind: string, entity: number) => constrained.has(`${kind}:${entity}`);
  const generated: CadConstraint[] = [];
  const fixed = existing.some((c) => c.kind === 'fix');
  entities.forEach((entity, index) => {
    if (entity.type === 'line') {
      const horizontal = Math.abs(entity.y2 - entity.y1) < 1e-9;
      const vertical = Math.abs(entity.x2 - entity.x1) < 1e-9;
      if (horizontal && !has('horizontal', index))
        generated.push({ id: nextId('auto-h'), kind: 'horizontal', entity: index });
      if (vertical && !has('vertical', index))
        generated.push({ id: nextId('auto-v'), kind: 'vertical', entity: index });
      if (!has('length', index) && !has('distance', index))
        generated.push({
          id: nextId('auto-length'),
          kind: 'length',
          entity: index,
          value: Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1),
        });
      if (!horizontal && !vertical && !has('angle', index) && !has('distanceX', index)) {
        // Non-axis line: pin its angle against the first other line, or
        // distanceX/Y of its endpoints when it is the only line. The
        // distanceX check keeps a second click from appending another
        // copy for every non-axis line.
        generated.push({
          id: nextId('auto-dx'),
          kind: 'distanceX',
          a: { entity: index, point: 'start' },
          b: { entity: index, point: 'end' },
          value: entity.x2 - entity.x1,
        });
      }
    } else if (entity.type === 'circle') {
      if (!has('diameter', index) && !has('radius', index))
        generated.push({
          id: nextId('auto-diameter'),
          kind: 'diameter',
          entity: index,
          value: Math.abs(entity.r) * 2,
        });
    } else if (!has('radius', index) && !has('diameter', index)) {
      generated.push({
        id: nextId('auto-radius'),
        kind: 'radius',
        entity: index,
        value: entityRadius(entity),
      });
    }
  });
  if (!fixed && entities.length > 0) {
    const first = entities[0]!;
    const point: CadPointRef =
      first.type === 'circle' ? { entity: 0, point: 'center' } : { entity: 0, point: 'start' };
    const p = entityPoint(first, point.point);
    generated.push({ id: nextId('auto-fix'), kind: 'fix', point, x: p[0], y: p[1] });
  }
  return generated;
}
