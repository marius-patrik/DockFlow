import type { PlaceableItem } from './pcb-help';

/** Move one item by a grid step (arrow-key nudge); others untouched. */
export function nudgeItem<T extends PlaceableItem>(
  items: T[],
  uuid: string,
  dx: number,
  dy: number,
): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, x: item.x + dx, y: item.y + dy } : item,
  );
}
