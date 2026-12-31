import { newUuid, type Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { segmentProjection } from './schematic-wiring-segment-projection';

/**
 * Diagonal bus entry stub from `point` toward the bus. The far end is
 * snapped onto the nearest bus segment within reach when one exists.
 */
export function addBusEntry(
  schematic: Schematic,
  point: Point,
  direction: { dx: number; dy: number } = { dx: 2.54, dy: 2.54 },
): { schematic: Schematic; entry: Schematic['busEntries'][number]; onBus: boolean } {
  let { dx, dy } = direction;
  if (dx === 0 && dy === 0) throw new Error('A bus entry needs a diagonal direction');
  const far: Point = [point[0] + dx, point[1] + dy];
  let onBus = false;
  for (const wire of schematic.wires) {
    if (wire.kind !== 'bus') continue;
    for (let i = 1; i < wire.points.length; i++) {
      const projection = segmentProjection(
        far,
        wire.points[i - 1] as Point,
        wire.points[i] as Point,
      );
      if (projection.distance <= 2.54) {
        dx = projection.point[0] - point[0];
        dy = projection.point[1] - point[1];
        onBus = true;
      }
    }
  }
  const entry = { uuid: newUuid(), x: point[0], y: point[1], dx, dy };
  return {
    entry,
    onBus,
    schematic: { ...schematic, busEntries: [...schematic.busEntries, entry] },
  };
}
