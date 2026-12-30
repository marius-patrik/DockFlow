import type { Board } from './board';
import type { BoardItem, SelectionFilter } from './board-navigation';
import { itemsAtPoint } from './items-at-point';

/** Next overlapping item after `currentUuid`, wrapping; null on a miss. */
export function cycleAtPoint(
  board: Board,
  point: [number, number],
  filter: SelectionFilter,
  currentUuid?: string | null,
): BoardItem | null {
  const hits = itemsAtPoint(board, point, filter);
  if (hits.length === 0) return null;
  const index = hits.findIndex((item) => item.uuid === currentUuid);
  return hits[(index + 1) % hits.length] ?? null;
}
