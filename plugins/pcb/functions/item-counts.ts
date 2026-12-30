import { BOARD_ITEM_KINDS, type BoardItem, type BoardItemKind } from './board-navigation';

export function itemCounts(items: BoardItem[]): Record<BoardItemKind, number> {
  const counts = Object.fromEntries(BOARD_ITEM_KINDS.map((k) => [k, 0])) as Record<
    BoardItemKind,
    number
  >;
  for (const item of items) counts[item.kind] += 1;
  return counts;
}
