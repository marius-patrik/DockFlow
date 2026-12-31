import type { BoardItem, SelectionFilter } from './board-navigation';

export function filterItems(items: BoardItem[], filter: SelectionFilter): BoardItem[] {
  return items.filter(
    (item) =>
      (filter.kinds.length === 0 || filter.kinds.includes(item.kind)) &&
      (filter.layers.length === 0 || filter.layers.includes(item.layer)),
  );
}
