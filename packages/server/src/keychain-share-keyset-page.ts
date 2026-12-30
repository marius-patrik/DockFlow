import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * keychain-shares page (database.md §22). Shares already
 * ordered `(created_at, id)` desc, so the shared
 * `(createdAt, id)` cursor tuple resumes them; an exact fit
 * and an empty page end with `nextCursor: null`.
 */
export function keychainShareKeysetPage<Row extends { id: string; createdAt: Date }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
        : null,
  };
}
