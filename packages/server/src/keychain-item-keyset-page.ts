import { encodeKeychainItemCursor } from './encode-keychain-item-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * keychain-items page (database.md §22). `nextCursor` carries
 * the `(title, id)` tuple of the last returned row whenever
 * the probe row exists beyond it; an exact fit and an empty
 * page end with `nextCursor: null`.
 */
export function keychainItemKeysetPage<Row extends { id: string; title: string }>(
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
