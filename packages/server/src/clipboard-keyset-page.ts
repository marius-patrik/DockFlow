import { encodeClipboardCursor } from './encode-clipboard-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one clipboard
 * page (database.md §22), applying both bounds the list has
 * always had: at most `limit` rows and at most `maxBytes` of
 * payload, whichever cuts first. The first row always rides
 * even past the byte cap, so a single oversized copy cannot
 * wedge the walk. `nextCursor` carries the
 * `(pinned, updated_at, id)` tuple of the last returned row
 * whenever fetched rows remain beyond it — probe row, byte-cap
 * cut, or both — so the next fetch resumes strictly after it
 * and the cut row reappears there. An exact fit (no rows left
 * over) and an empty page end with `nextCursor: null`.
 */
export function clipboardKeysetPage<
  Row extends { id: number; pinned: boolean; updatedAt: Date; sizeBytes: number },
>(rows: Row[], limit: number, maxBytes: number): { items: Row[]; nextCursor: string | null } {
  const items: Row[] = [];
  let bytes = 0;
  for (const row of rows) {
    if (items.length >= limit) break;
    if (items.length > 0 && bytes + row.sizeBytes > maxBytes) break;
    items.push(row);
    bytes += row.sizeBytes;
  }
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > items.length && last
        ? encodeClipboardCursor({
            pinned: last.pinned,
            updatedAt: last.updatedAt.toISOString(),
            id: last.id,
          })
        : null,
  };
}
