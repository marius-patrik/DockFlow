import type { Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { findWire } from './schematic-wiring-find-wire';
import { replaceWire } from './schematic-wiring-replace-wire';

/** Move one segment of a wire by a delta, keeping its neighbours joined. */
export function dragWireSegment(
  schematic: Schematic,
  uuid: string,
  segmentIndex: number,
  delta: Point,
): Schematic {
  const wire = findWire(schematic, uuid);
  if (segmentIndex < 0 || segmentIndex >= wire.points.length - 1) {
    throw new Error('Wire segment not found');
  }
  const points = wire.points.map((point, index) =>
    index === segmentIndex || index === segmentIndex + 1
      ? ([point[0] + delta[0], point[1] + delta[1]] as Point)
      : point,
  );
  return replaceWire(schematic, { ...wire, points });
}
