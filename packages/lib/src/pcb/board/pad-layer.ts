import type { FootprintInstance, Pad } from '@dockflow/lib/pcb/board/board-types';

export const padLayer = (footprint: FootprintInstance, pad: Pad) =>
  pad.type === 'thru_hole' ? 'F.Cu' : footprint.layer;
