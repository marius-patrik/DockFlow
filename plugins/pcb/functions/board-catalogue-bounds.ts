import type { Board } from './board';
import { boardItems } from './board-items';
import type { Bounds } from './board-navigation';
import { boundsOf } from './board-navigation-bounds-of';

export function boardCatalogueBounds(board: Board): Bounds | null {
  const items = boardItems(board);
  if (items.length === 0) return null;
  return boundsOf(
    items.flatMap(
      (i) =>
        [
          [i.bounds.minX, i.bounds.minY],
          [i.bounds.maxX, i.bounds.maxY],
        ] as Array<[number, number]>,
    ),
  );
}
