import type { FootprintTemplate } from '@dockflow/lib/pcb/board/board-types';
import { smd } from '@dockflow/lib/pcb/board/smd';

export const twoPad = (pitch: number, w: number, h: number): FootprintTemplate => ({
  pads: [smd('1', -pitch / 2, 0, w, h), smd('2', pitch / 2, 0, w, h)],
  courtyard: [pitch + w + 0.5, h + 0.5],
});
