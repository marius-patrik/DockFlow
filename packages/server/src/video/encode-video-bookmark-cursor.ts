/**
 * Opaque keyset cursor for the video bookmarks list
 * (database.md §22): bookmarks for one file page in
 * `(position_sec, id)` asc — the position order the list
 * already used, with id breaking equal-position ties
 * deterministically. Base64url JSON; no authority — the
 * query still scopes to the caller and the file path.
 */
export interface VideoBookmarkCursor {
  /** Position sort key of the last returned bookmark. */
  positionSec: number;
  /** Unique tie-break id of the last returned bookmark. */
  id: number;
}

export function encodeVideoBookmarkCursor(cursor: VideoBookmarkCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
