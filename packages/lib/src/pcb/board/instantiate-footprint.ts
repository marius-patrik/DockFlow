import { FOOTPRINT_LIBRARY, type FootprintInstance } from '@dockflow/lib/pcb/board/board-types';
import { twoPad } from '@dockflow/lib/pcb/board/two-pad';
import { newUuid } from '@dockflow/lib/pcb/schematic';

export function instantiateFootprint(
  libId: string,
  reference: string,
  value: string,
  x: number,
  y: number,
): FootprintInstance {
  const template = FOOTPRINT_LIBRARY[libId] ?? twoPad(2.54, 1.0, 1.0);
  return {
    uuid: newUuid(),
    libId,
    reference,
    value,
    x,
    y,
    angle: 0,
    layer: 'F.Cu',
    pads: template.pads.map((pad) => ({ ...pad, layers: [...pad.layers], netId: 0 })),
    courtyardWidth: template.courtyard[0],
    courtyardHeight: template.courtyard[1],
  };
}
