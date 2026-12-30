import { encodeKeysetCursor } from '../encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one page
 * (database.md §22): the extra row only proves another page
 * exists, and `nextCursor` carries the (sort-key, id) tuple of
 * the last returned row so the next fetch resumes strictly
 * after it — no overlap, no gap, stable under equal timestamps
 * because id breaks the tie. An exact page-size result (no
 * probe row) and an empty page both end with `nextCursor: null`.
 */
export function browserKeysetPage<Row extends { id: number }>(
  rows: Row[],
  limit: number,
  sortKeyOf: (row: Row) => Date,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: sortKeyOf(last).toISOString(), id: String(last.id) })
        : null,
  };
}
