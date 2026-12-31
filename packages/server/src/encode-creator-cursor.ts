/**
 * Opaque keyset cursor for the creator lists (database.md
 * §22): diagrams/sheet/slide/illustrator/blender/cad/document
 * all order `(updated_at, id)` desc — the order they already
 * used — and slide prepends pinned-first, so `pinned` rides
 * in the tuple for that family (a cursor minted on the last
 * pinned deck resumes into unpinned decks at the right
 * place). Base64url JSON; no authority — the query still
 * scopes to the caller.
 */
export interface CreatorCursor {
  /** Slide only: pinned flag of the last returned row. */
  pinned?: boolean;
  /** ISO `updated_at` sort key of the last returned row. */
  updatedAt: string;
  /** Unique tie-break id of the last returned row. */
  id: number;
}

export function encodeCreatorCursor(cursor: CreatorCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
