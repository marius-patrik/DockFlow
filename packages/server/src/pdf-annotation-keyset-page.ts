import { encodePdfAnnotationCursor } from './encode-pdf-annotation-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * pdf-annotations page (database.md §22). `nextCursor`
 * carries the `(page, created_at, id)` tuple of the last
 * returned row whenever the probe row exists beyond it; an
 * exact fit and an empty page end with `nextCursor: null`.
 */
export function pdfAnnotationKeysetPage<Row extends { id: number; page: number; createdAt: Date }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodePdfAnnotationCursor({
            page: last.page,
            createdAt: last.createdAt.toISOString(),
            id: last.id,
          })
        : null,
  };
}
