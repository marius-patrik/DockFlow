import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one SSH-host page
 * (database.md §22): rows arrive oldest-first on `(created_at, id)`,
 * so the probe row proves a next page exists and `nextCursor`
 * carries the tuple of the last returned row — the next fetch
 * resumes strictly after it, with no overlap and no gap even when
 * hosts are created or deleted between pages. An exact page-size
 * result ends with `nextCursor: null`.
 */
export function hostsKeysetPage<Row extends { id: number; createdAt: Date }>(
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
