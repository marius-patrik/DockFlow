import type { Board } from './board';
import { boardBounds } from './board-bounds';
import type { PlotOptions } from './manufacturing-plots';

export const transform = (board: Board, options: PlotOptions) => {
  const bounds = boardBounds(board);
  const scale = options.scale ?? 1;
  return {
    bounds,
    scale,
    x: (value: number) =>
      (options.mirror ? bounds.minX + bounds.width - (value - bounds.minX) : value) * scale,
    y: (value: number) => value * scale,
  };
};
