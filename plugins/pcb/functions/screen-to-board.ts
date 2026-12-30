import type { BoardView } from './board-canvas';

/** Screen px → board point, exact inverse of boardToScreen. */
export function screenToBoard(
  view: BoardView,
  point: [number, number],
  flipped = false,
  flipAxisX = 0,
): [number, number] {
  const bx = (point[0] - view.x) / view.scale;
  return [flipped ? 2 * flipAxisX - bx : bx, (point[1] - view.y) / view.scale];
}
