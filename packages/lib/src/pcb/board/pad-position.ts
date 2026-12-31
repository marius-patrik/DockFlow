import type { FootprintInstance, Pad } from '@dockflow/lib/pcb/board/board-types';

/** Pad centre in board coordinates (rotation + side flip applied). */
export function padPosition(footprint: FootprintInstance, pad: Pad): [number, number] {
  const flipped = footprint.layer === 'B.Cu';
  const localX = flipped ? -pad.x : pad.x;
  const radians = (footprint.angle * Math.PI) / 180;
  return [
    footprint.x + localX * Math.cos(radians) - pad.y * Math.sin(radians),
    footprint.y + localX * Math.sin(radians) + pad.y * Math.cos(radians),
  ];
}
