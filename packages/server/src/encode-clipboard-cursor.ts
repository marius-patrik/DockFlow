/**
 * Opaque keyset cursor for the clipboard history list
 * (database.md §22): the `(pinned, updated_at, id)` sort tuple of
 * the last row of a page, base64url JSON. Pinned rides in the
 * tuple because the list orders pinned-first; without it a cursor
 * minted on the last pinned row would resume inside the unpinned
 * rows at the wrong place. The cursor carries no authority — the
 * query still scopes to the caller.
 */
export interface ClipboardCursor {
  pinned: boolean;
  /** ISO `updated_at` sort key of the last returned row. */
  updatedAt: string;
  /** Unique tie-break id of the last returned row. */
  id: number;
}

export function encodeClipboardCursor(cursor: ClipboardCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
