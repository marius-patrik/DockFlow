import { type BoardView, MAX_SCALE, MIN_SCALE } from './board-canvas';
import { screenToBoard } from './screen-to-board';

const clampScale = (scale: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number.isFinite(scale) && scale > 0 ? scale : 1));

/** Zoom by `factor` keeping the board point under `anchorPx` fixed. */
export function zoomAtPoint(
  view: BoardView,
  anchorPx: [number, number],
  factor: number,
  flipped = false,
  flipAxisX = 0,
): BoardView {
  const scale = clampScale(view.scale * (Number.isFinite(factor) && factor > 0 ? factor : 1));
  const board = screenToBoard(view, anchorPx, flipped, flipAxisX);
  const bx = flipped ? 2 * flipAxisX - board[0] : board[0];
  return { x: anchorPx[0] - bx * scale, y: anchorPx[1] - board[1] * scale, scale };
}
