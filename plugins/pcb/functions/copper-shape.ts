import type { BoardGraphic } from './board';
import { newUuid } from './schematic';
import type { Point } from './zones';

/** Filled copper graphic shape (polygon on a copper layer). */
export function copperShape(input: {
  layer: string;
  polygon: Point[];
  netId?: number | undefined;
}): BoardGraphic {
  return {
    uuid: newUuid(),
    kind: 'polygon',
    layer: input.layer,
    start: input.polygon[0] ?? [0, 0],
    end: input.polygon[1] ?? [0, 0],
    width: 0,
    polygon: input.polygon,
    filled: true,
    ...(input.netId !== undefined ? { netId: input.netId } : {}),
  };
}
