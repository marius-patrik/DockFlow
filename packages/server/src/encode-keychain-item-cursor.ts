/**
 * Opaque keyset cursor for the keychain items list
 * (database.md §22): items page in `(title, id)` asc — the
 * title order the list already used, with id breaking
 * equal-title ties deterministically. Base64url JSON; no
 * authority and no secret material — title/id are the list's
 * plaintext metadata, and the query still scopes to the caller.
 */
export interface KeychainItemCursor {
  /** Title sort key of the last returned item. */
  title: string;
  /** Unique tie-break id of the last returned item. */
  id: string;
}

export function encodeKeychainItemCursor(cursor: KeychainItemCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
