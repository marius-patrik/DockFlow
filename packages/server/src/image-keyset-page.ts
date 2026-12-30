import { decodeKeysetCursor } from './decode-keyset-cursor';
import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * One keyset page of image document summaries (database.md §22).
 * Summaries arrive unsorted (own + shared documents merged from
 * disk); they page on the `(updatedAt, id)` tuple descending, so
 * documents sharing an `updatedAt` still page deterministically by
 * id and a concurrent save cannot shift a page the way OFFSET
 * would. The cursor is the tuple of the last returned summary;
 * an exact page-size result ends with `nextCursor: null`.
 * Malformed cursors fail closed via `decodeKeysetCursor`.
 */
export function imageKeysetPage<Item extends { id: string; updatedAt: string }>(
  summaries: Item[],
  options: { cursor?: string | undefined; limit: number },
): { items: Item[]; nextCursor: string | null } {
  const cursor = options.cursor ? decodeKeysetCursor(options.cursor) : null;
  const sorted = [...summaries].sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id),
  );
  const afterCursor = cursor
    ? sorted.filter(
        (item) =>
          item.updatedAt < cursor.createdAt ||
          (item.updatedAt === cursor.createdAt && item.id < cursor.id),
      )
    : sorted;
  const items = afterCursor.slice(0, options.limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      afterCursor.length > options.limit && last
        ? encodeKeysetCursor({ createdAt: last.updatedAt, id: last.id })
        : null,
  };
}
