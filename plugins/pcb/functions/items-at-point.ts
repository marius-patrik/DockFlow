import type { Board } from './board';
import { boardItems } from './board-items';
import type { BoardItem, Bounds, SelectionFilter } from './board-navigation';
import { filterItems } from './filter-items';

const areaOf = (b: Bounds) => Math.max(0, b.maxX - b.minX) * Math.max(0, b.maxY - b.minY);

/** Overlapping items at a point, smallest first (pad before zone). */
export function itemsAtPoint(
  board: Board,
  point: [number, number],
  filter: SelectionFilter,
): BoardItem[] {
  return filterItems(boardItems(board), filter)
    .filter(
      (item) =>
        point[0] >= item.bounds.minX &&
        point[0] <= item.bounds.maxX &&
        point[1] >= item.bounds.minY &&
        point[1] <= item.bounds.maxY,
    )
    .sort((a, b) => areaOf(a.bounds) - areaOf(b.bounds) || a.uuid.localeCompare(b.uuid));
}
