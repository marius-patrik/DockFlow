import { encodeKeychainItemCursor } from './encode-keychain-item-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one keychain-items
 * page (database.md §22). Rows arrive `(title, id)` ascending, so
 * the cursor carries that tuple and concurrent item creation
 * cannot shift a page the way OFFSET would. An exact page-size
 * result ends with `nextCursor: null`.
 */
export function keychainItemsKeysetPage<Row extends { id: string; title: string }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeKeychainItemCursor({ title: last.title, id: last.id })
        : null,
  };
}
