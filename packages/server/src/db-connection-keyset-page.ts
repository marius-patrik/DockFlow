import { encodeDbConnectionCursor } from './encode-db-connection-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * database-connections page (database.md §22). `nextCursor`
 * carries the `(name, id)` tuple of the last returned row
 * whenever the probe row exists beyond it; an exact fit and an
 * empty page end with `nextCursor: null`.
 */
export function dbConnectionKeysetPage<Row extends { id: number; name: string }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeDbConnectionCursor({ name: last.name, id: last.id })
        : null,
  };
}
