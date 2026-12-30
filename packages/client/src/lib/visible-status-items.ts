import { isStatusItemVisible } from './is-status-item-visible';

/** Drop hidden items from a contribution list, preserving order. */
export function visibleStatusItems<T extends { id: string }>(
  items: readonly T[],
  hidden: readonly string[],
): T[] {
  return items.filter((item) => isStatusItemVisible(hidden, item.id));
}
