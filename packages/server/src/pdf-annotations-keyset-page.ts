import { encodePdfAnnotationCursor } from './encode-pdf-annotation-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * `pdf.annotations.list` page (database.md §22). Rows arrive
 * `(page, created_at, id)` ascending — reading order — so the
 * cursor carries that exact tuple and annotations sharing a page
 * and timestamp still page deterministically by id. An exact
 * page-size result ends with `nextCursor: null`.
 */
export function pdfAnnotationsKeysetPage<Row extends { id: number; page: number; createdAt: Date }>(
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
