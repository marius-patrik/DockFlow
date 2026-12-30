import type { KeyboardEvent } from 'react';
import { nextRovingIndex } from './next-roving-index';

/**
 * Container keydown handler for roving-tabindex groups (UX §8):
 * arrows/Home/End move focus between the container's items matching
 * `itemSelector`, keeping exactly one tab stop. With `activate` the
 * newly focused item is also clicked (ARIA tabs: automatic
 * activation); menus pass false and activate on Enter/Space natively.
 * Returns true when the key was consumed.
 */
export function handleRovingKeyDown(
  event: KeyboardEvent<HTMLElement>,
  itemSelector: string,
  orientation: 'horizontal' | 'vertical' = 'horizontal',
  activate = true,
): boolean {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(itemSelector)].filter(
    (item) => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true',
  );
  const current = items.indexOf(document.activeElement as HTMLElement);
  const next = nextRovingIndex(current, event.key, items.length, orientation);
  if (next === null) return false;
  event.preventDefault();
  for (const [index, item] of items.entries()) item.tabIndex = index === next ? 0 : -1;
  items[next]?.focus();
  if (activate) items[next]?.click();
  return true;
}
