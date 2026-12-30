import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one music
 * acquisitions page (database.md §22). Rows arrive
 * `(created_at, id)` descending; the extra probe row only proves
 * a next page exists, and `nextCursor` carries the tuple of the
 * last returned row so the next page starts strictly after it.
 * An exact page-size result ends with `nextCursor: null`.
 */
export function musicAcquisitionsKeysetPage<Row extends { id: number; createdAt: Date }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.createdAt.toISOString(), id: String(last.id) })
        : null,
  };
}
