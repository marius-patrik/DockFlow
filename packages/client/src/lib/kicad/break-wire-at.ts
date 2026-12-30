import { newUuid, type Schematic, type Wire } from './schematic';
import type { Point } from './schematic-wiring';
import { findWire } from './schematic-wiring-find-wire';
import { pointOnSegment } from './schematic-wiring-point-on-segment';
import { samePoint } from './schematic-wiring-same-point';

/** Split a wire into two wires at a point lying on it. */
export function breakWireAt(
  schematic: Schematic,
  uuid: string,
  point: Point,
): { schematic: Schematic; wires: Wire[] } {
  const wire = findWire(schematic, uuid);
  for (let i = 1; i < wire.points.length; i++) {
    const a = wire.points[i - 1] as Point;
    const b = wire.points[i] as Point;
    if (!pointOnSegment(point, a, b)) continue;
    if (samePoint(point, a) || samePoint(point, b)) {
      throw new Error('Break point is already a wire vertex');
    }
    const first: Wire = { ...wire, points: [...wire.points.slice(0, i), point] };
    const second: Wire = { ...wire, uuid: newUuid(), points: [point, ...wire.points.slice(i)] };
    return {
      wires: [first, second],
      schematic: {
        ...schematic,
        wires: schematic.wires.flatMap((candidate) =>
          candidate.uuid === uuid ? [first, second] : [candidate],
        ),
      },
    };
  }
  throw new Error('Break point does not lie on the wire');
}
