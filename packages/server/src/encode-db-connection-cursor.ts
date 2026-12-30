/**
 * Opaque keyset cursor for the database-connections list
 * (database.md §22): connections page in `(name, id)` asc — the
 * name order the list already used, with id breaking equal-name
 * ties deterministically. Base64url JSON; no authority — the
 * query still scopes to the caller.
 */
export interface DbConnectionCursor {
  /** Name sort key of the last returned connection. */
  name: string;
  /** Unique tie-break id of the last returned connection. */
  id: number;
}

export function encodeDbConnectionCursor(cursor: DbConnectionCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
