import { encodeKeysetCursor } from '../encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one conversations page
 * (database.md §22). Rows arrive `(updated_at, id)` descending, so
 * `nextCursor` carries that tuple of the last returned row and the
 * next fetch resumes strictly after it — no overlap, no gap, and
 * concurrent updates cannot shift a page the way OFFSET would. An
 * exact page-size result ends with `nextCursor: null`.
 */
export function conversationsKeysetPage<Row extends { id: number; updatedAt: Date }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.updatedAt.toISOString(), id: String(last.id) })
        : null,
  };
}
