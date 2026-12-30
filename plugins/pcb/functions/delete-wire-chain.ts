import type { Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { findWire } from './schematic-wiring-find-wire';
import { pointOnSegment } from './schematic-wiring-point-on-segment';
import { samePoint } from './schematic-wiring-same-point';

/** Delete a whole connected wire chain (touching endpoints/segments). */
export function deleteWireChain(
  schematic: Schematic,
  uuid: string,
): { schematic: Schematic; removed: string[] } {
  findWire(schematic, uuid);
  const removed = new Set<string>([uuid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const wire of schematic.wires) {
      if (removed.has(wire.uuid)) continue;
      const touches = schematic.wires
        .filter((candidate) => removed.has(candidate.uuid))
        .some((chainWire) =>
          chainWire.points.some((chainPoint) =>
            wire.points.some(
              (point, index) =>
                samePoint(point, chainPoint) ||
                (index > 0 && pointOnSegment(chainPoint, wire.points[index - 1] as Point, point)),
            ),
          ),
        );
      if (touches) {
        removed.add(wire.uuid);
        grew = true;
      }
    }
  }
  return {
    removed: [...removed],
    schematic: { ...schematic, wires: schematic.wires.filter((wire) => !removed.has(wire.uuid)) },
  };
}
