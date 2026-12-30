import type { BoardGrid } from './board-setup';

export function defaultGrid(): BoardGrid {
  return {
    presetId: '0.25mm',
    xMm: 0.25,
    yMm: 0.25,
    magnetic: { pads: true, trackEnds: true, graphics: true, origin: true },
  };
}
