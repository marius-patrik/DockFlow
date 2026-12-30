import { newUuid, type Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { samePoint } from './schematic-wiring-same-point';

/** Manual junction place/remove at a point. */
export function toggleJunction(
  schematic: Schematic,
  point: Point,
): { schematic: Schematic; placed: boolean } {
  const existing = schematic.junctions.find((junction) =>
    samePoint([junction.x, junction.y], point),
  );
  if (existing) {
    return {
      placed: false,
      schematic: {
        ...schematic,
        junctions: schematic.junctions.filter((junction) => junction.uuid !== existing.uuid),
      },
    };
  }
  return {
    placed: true,
    schematic: {
      ...schematic,
      junctions: [...schematic.junctions, { uuid: newUuid(), x: point[0], y: point[1] }],
    },
  };
}
