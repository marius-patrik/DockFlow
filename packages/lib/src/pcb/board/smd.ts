import type { Pad } from '@dockflow/lib/pcb/board/board-types';

export const smd = (
  number: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Omit<Pad, 'netId'> => ({
  number,
  type: 'smd',
  shape: 'roundrect',
  x,
  y,
  width: w,
  height: h,
  layers: ['F.Cu', 'F.Paste', 'F.Mask'],
});
