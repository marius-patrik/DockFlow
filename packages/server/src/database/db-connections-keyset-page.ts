import { encodeDbConnectionCursor } from './encode-db-connection-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * `db.connections.list` page (database.md §22). Rows arrive
 * `(name, id)` ascending; the probe row only proves another page
 * exists, and `nextCursor` carries the tuple of the last returned
 * row so the next fetch resumes strictly after it — no overlap, no
 * gap, and concurrent inserts cannot shift the page the way OFFSET
 * would. An exact page-size result ends with `nextCursor: null`.
 */
export function dbConnectionsKeysetPage<Row extends { id: number; name: string }>(
  rows: Row[],
  limit: number,
): { connections: Row[]; nextCursor: string | null } {
  const connections = rows.slice(0, limit);
  const last = connections[connections.length - 1];
  return {
    connections,
    nextCursor:
      rows.length > limit && last
        ? encodeDbConnectionCursor({ name: last.name, id: last.id })
        : null,
  };
}
