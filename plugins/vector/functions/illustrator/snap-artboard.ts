import type { Rect } from './artboard-view';

/** Snap a moving board's edges to other boards, guides and grid. */
export function snapArtboard(
  board: Rect,
  others: Rect[],
  options: {
    guides?: { orientation: 'horizontal' | 'vertical'; position: number }[];
    grid?: number | undefined;
    threshold?: number | undefined;
  } = {},
): Rect {
  const threshold = options.threshold ?? 6;
  const xs = others.flatMap((o) => [o.x, o.x + o.width]);
  const ys = others.flatMap((o) => [o.y, o.y + o.height]);
  for (const guide of options.guides ?? [])
    (guide.orientation === 'vertical' ? xs : ys).push(guide.position);
  const snap = (value: number, size: number, targets: number[]) => {
    let best = value;
    let bestDelta = threshold + 1;
    for (const target of targets)
      for (const edge of [value, value + size]) {
        const delta = Math.abs(target - edge);
        if (delta < bestDelta) {
          bestDelta = delta;
          best = value + (target - edge);
        }
      }
    if (options.grid && options.grid > 0) {
      const gridded = Math.round(value / options.grid) * options.grid;
      if (Math.abs(gridded - value) < bestDelta) best = gridded;
    }
    return best;
  };
  return { ...board, x: snap(board.x, board.width, xs), y: snap(board.y, board.height, ys) };
}
