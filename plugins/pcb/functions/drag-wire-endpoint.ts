import type { Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { findWire } from './schematic-wiring-find-wire';
import { replaceWire } from './schematic-wiring-replace-wire';

/** Move a wire endpoint (first or last point) to a new position. */
export function dragWireEndpoint(
  schematic: Schematic,
  uuid: string,
  end: 'start' | 'end',
  point: Point,
): Schematic {
  const wire = findWire(schematic, uuid);
  const points = wire.points.map((candidate, index) =>
    (end === 'start' && index === 0) || (end === 'end' && index === wire.points.length - 1)
      ? point
      : candidate,
  );
  return replaceWire(schematic, { ...wire, points });
}
