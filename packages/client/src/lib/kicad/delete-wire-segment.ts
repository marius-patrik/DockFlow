import { newUuid, type Schematic, type Wire } from './schematic';
import { findWire } from './schematic-wiring-find-wire';

/** Delete one segment; the remainder stays as up to two wires. */
export function deleteWireSegment(
  schematic: Schematic,
  uuid: string,
  segmentIndex: number,
): Schematic {
  const wire = findWire(schematic, uuid);
  if (segmentIndex < 0 || segmentIndex >= wire.points.length - 1) {
    throw new Error('Wire segment not found');
  }
  const before = wire.points.slice(0, segmentIndex + 1);
  const after = wire.points.slice(segmentIndex + 1);
  const pieces: Wire[] = [];
  if (before.length >= 2) pieces.push({ ...wire, points: before });
  if (after.length >= 2) pieces.push({ ...wire, uuid: newUuid(), points: after });
  return {
    ...schematic,
    wires: schematic.wires.flatMap((candidate) => (candidate.uuid === uuid ? pieces : [candidate])),
  };
}
