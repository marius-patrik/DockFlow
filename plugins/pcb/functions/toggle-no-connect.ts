import { newUuid, type Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { samePoint } from './schematic-wiring-same-point';

/** No-connect flag place/remove; ERC treats flagged pins as intentional. */
export function toggleNoConnect(
  schematic: Schematic,
  point: Point,
): { schematic: Schematic; placed: boolean } {
  const existing = schematic.noConnects.find((nc) => samePoint([nc.x, nc.y], point));
  if (existing) {
    return {
      placed: false,
      schematic: {
        ...schematic,
        noConnects: schematic.noConnects.filter((nc) => nc.uuid !== existing.uuid),
      },
    };
  }
  return {
    placed: true,
    schematic: {
      ...schematic,
      noConnects: [...schematic.noConnects, { uuid: newUuid(), x: point[0], y: point[1] }],
    },
  };
}
