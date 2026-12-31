/**
 * Opaque keyset cursor for the profiles list (database.md §22):
 * profile folders page in folder-name order, and the folder name
 * is unique per account, so it is the whole tuple. Base64url
 * JSON; no authority — the query still scopes to the caller.
 */
export interface ProfileCursor {
  /** Folder name of the last returned profile. */
  entry: string;
}

export function encodeProfileCursor(cursor: ProfileCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
