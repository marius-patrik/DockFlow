import type { PlaceableItem } from './pcb-help';

/**
 * Next selection when cycling with Tab / Shift+Tab through placed
 * items in reading order (top-to-bottom, left-to-right).
 */
export function cycleSelection<T extends PlaceableItem>(
  items: T[],
  currentUuid: string | null,
  direction: 1 | -1 = 1,
): string | null {
  if (items.length === 0) return null;
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const index = ordered.findIndex((item) => item.uuid === currentUuid);
  if (index === -1) return ordered[direction === 1 ? 0 : ordered.length - 1]?.uuid ?? '';
  return ordered[(index + direction + ordered.length) % ordered.length]?.uuid ?? '';
}
