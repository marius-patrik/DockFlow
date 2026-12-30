import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * One keyset page of admin account rows (database.md §22).
 * Rows arrive from SQL already ordered by `(createdAt, id)` asc
 * with a `limit + 1` probe row; the probe row only proves a next
 * page exists and is never returned. The cursor is the
 * `(createdAt, id)` tuple of the last returned account, so
 * accounts sharing a `createdAt` still page deterministically
 * and a concurrent sign-up cannot shift a page the way OFFSET
 * would. An exact page-size result ends with `nextCursor: null`.
 */
export function adminUsersKeysetPage<Row extends { id: string; createdAt: Date }>(
  probedRows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = probedRows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      probedRows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
        : null,
  };
}
