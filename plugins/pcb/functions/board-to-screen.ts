import type { BoardView } from './board-canvas';

/** Board point → screen px. Flipped mirrors about `flipAxisX` (board mm). */
export function boardToScreen(
  view: BoardView,
  point: [number, number],
  flipped = false,
  flipAxisX = 0,
): [number, number] {
  const bx = flipped ? 2 * flipAxisX - point[0] : point[0];
  return [view.x + bx * view.scale, view.y + point[1] * view.scale];
}
