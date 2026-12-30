import type { FootprintInstance } from './board';
import { normalizeAngle } from './normalize-angle';
import { round6 } from './placement-round6';
import { newUuid } from './schematic';

export function cloneFootprint(
  source: FootprintInstance,
  reference: string,
  x: number,
  y: number,
  angle: number,
): FootprintInstance {
  return {
    ...source,
    uuid: newUuid(),
    reference,
    x: round6(x),
    y: round6(y),
    angle: normalizeAngle(angle),
    locked: false,
    pads: source.pads.map((pad) => ({ ...pad, layers: [...pad.layers] })),
  };
}
