import { encodeCreatorCursor } from './encode-creator-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one creator-list
 * page (database.md §22). `nextCursor` carries the
 * `(updated_at, id)` tuple of the last returned row whenever
 * the probe row exists beyond it; an exact fit and an empty
 * page end with `nextCursor: null`. Slide passes `pinnedOf`
 * so its pinned-first tuple rides in the cursor too.
 */
export function creatorKeysetPage<Row extends { id: number; updatedAt: Date }>(
  rows: Row[],
  limit: number,
  pinnedOf?: (row: Row) => boolean,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeCreatorCursor({
            ...(pinnedOf ? { pinned: pinnedOf(last) } : {}),
            updatedAt: last.updatedAt.toISOString(),
            id: last.id,
          })
        : null,
  };
}
