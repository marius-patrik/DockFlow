/**
 * Opaque keyset (cursor) pagination token for `db.connections.list`
 * (database.md §22): the `(name, id)` sort-key tuple of the last
 * row of a page, base64url JSON. The list keeps its name ordering,
 * so the cursor carries the name plus the unique id tie-break for
 * connections that share a name. The query still scopes to the
 * caller, so the cursor carries no authority.
 */
export interface DbConnectionCursor {
  /** Name sort key of the last returned row. */
  name: string;
  /** Unique tie-break id of the last returned row. */
  id: number;
}

export function encodeDbConnectionCursor(cursor: DbConnectionCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
