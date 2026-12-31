import type { PlaceableItem } from './pcb-help';

export function mirrorItem<T extends PlaceableItem>(
  items: T[],
  uuid: string,
  axis: 'x' | 'y',
): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, mirror: item.mirror === axis ? undefined : axis } : item,
  );
}
