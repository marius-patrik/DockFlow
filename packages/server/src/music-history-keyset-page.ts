import { encodeTupleCursor } from './encode-tuple-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one music-history
 * page (database.md §22). Rows arrive `(played_at, id)` descending
 * from SQL, so the cursor carries that tuple and concurrent plays
 * cannot shift a page the way OFFSET (or the old in-memory slice
 * over a capped 5000-row fetch) would. An exact page-size result
 * ends with `nextCursor: null`.
 */
export function musicHistoryKeysetPage<Row extends { id: number; playedAt: Date }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeTupleCursor({
            key: last.playedAt.toISOString(),
            id: String(last.id).padStart(20, '0'),
          })
        : null,
  };
}
