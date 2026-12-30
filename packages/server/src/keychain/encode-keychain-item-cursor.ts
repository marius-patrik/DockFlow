/**
 * Opaque keyset (cursor) pagination token for `keychain.items.list`
 * (database.md §22): the `(title, id)` sort-key tuple of the last
 * row of a page, base64url JSON. The list keeps its title ordering,
 * so the cursor carries the title plus the unique id tie-break for
 * items that share a title. The query still scopes to the caller,
 * so the cursor carries no authority.
 */
export interface KeychainItemCursor {
  /** Title sort key of the last returned row. */
  title: string;
  /** Unique tie-break id of the last returned row. */
  id: string;
}

export function encodeKeychainItemCursor(cursor: KeychainItemCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
