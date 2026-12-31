import type { PlaceableItem } from './pcb-help';

export function rotateItem<T extends PlaceableItem>(items: T[], uuid: string, degrees = 90): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, angle: (item.angle + degrees) % 360 } : item,
  );
}
