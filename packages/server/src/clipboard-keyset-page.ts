import { encodeClipboardCursor } from './encode-clipboard-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one clipboard page
 * (database.md §22), applying the response byte bound in the same
 * pass: rows are pinned-first/newest-first, so whichever bound
 * bites first, truncation drops the oldest rows and `nextCursor`
 * carries the `(pinned, updated_at, id)` tuple of the last
 * returned row so the next fetch resumes strictly after it — no
 * overlap, no gap. The first row always rides even when it alone
 * exceeds the byte bound, so a page is never empty while rows
 * remain and paging always makes progress. An exact page-size
 * result within the byte bound ends with `nextCursor: null`.
 */
export function clipboardKeysetPage<Row extends { id: number; pinned: boolean; updatedAt: Date }>(
  rows: Row[],
  limit: number,
  sizeOf: (row: Row) => number,
  maxBytes: number,
): { items: Row[]; nextCursor: string | null } {
  const items: Row[] = [];
  let bytes = 0;
  for (const row of rows.slice(0, limit)) {
    const size = sizeOf(row);
    if (items.length > 0 && bytes + size > maxBytes) break;
    items.push(row);
    bytes += size;
  }
  const last = items[items.length - 1];
  const hasMore = items.length < rows.length;
  return {
    items,
    nextCursor:
      hasMore && last
        ? encodeClipboardCursor({
            pinned: last.pinned,
            updatedAt: last.updatedAt.toISOString(),
            id: last.id,
          })
        : null,
  };
}
