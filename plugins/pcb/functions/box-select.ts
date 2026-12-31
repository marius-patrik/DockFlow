import type { Board } from './board';
import { boardItems } from './board-items';
import type { Bounds, SelectionFilter } from './board-navigation';
import { filterItems } from './filter-items';

const intersects = (a: Bounds, b: Bounds) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

const contains = (outer: Bounds, inner: Bounds) =>
  inner.minX >= outer.minX &&
  inner.maxX <= outer.maxX &&
  inner.minY >= outer.minY &&
  inner.maxY <= outer.maxY;

/** Drag-box selection; rect corners may arrive in any order. */
export function boxSelect(
  board: Board,
  rect: Bounds,
  filter: SelectionFilter,
  mode: 'intersect' | 'contain' = 'intersect',
): string[] {
  const box: Bounds = {
    minX: Math.min(rect.minX, rect.maxX),
    minY: Math.min(rect.minY, rect.maxY),
    maxX: Math.max(rect.minX, rect.maxX),
    maxY: Math.max(rect.minY, rect.maxY),
  };
  return filterItems(boardItems(board), filter)
    .filter((item) =>
      mode === 'contain' ? contains(box, item.bounds) : intersects(box, item.bounds),
    )
    .map((item) => item.uuid);
}
