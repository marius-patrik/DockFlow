import type { Board } from '../board';
import { dragCorner } from './drag-corner';
import type { Point } from './routing-types';

/** Drag a via; connected track ends follow. */
export function dragVia(board: Board, uuid: string, to: Point): Board {
  const via = board.vias.find((entry) => entry.uuid === uuid);
  if (!via) return board;
  return dragCorner(board, [via.x, via.y], [to[0] - via.x, to[1] - via.y]);
}
