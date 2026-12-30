/**
 * Opaque keyset (cursor) pagination token for `music.libraryPage`
 * (database.md §22): the sort-key tuple of the last row of a page,
 * base64url JSON. The sort is part of the cursor so a cursor minted
 * under one ordering can never resume inside another; the query
 * still scopes to the caller, so the cursor carries no authority.
 */
export type MusicLibrarySort = 'title' | 'artist' | 'album' | 'dateAdded';

export interface MusicLibraryCursor {
  /** Ordering the cursor was minted under. */
  sort: MusicLibrarySort;
  /** Sort-key value of the last returned row (ISO instant for dateAdded). */
  key: string;
  /** Unique tie-break id of the last returned row. */
  id: number;
}

export function encodeMusicLibraryCursor(cursor: MusicLibraryCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
