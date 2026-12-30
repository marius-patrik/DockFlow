/**
 * Opaque keyset cursor for the conversations trash list
 * (database.md §22): trashed conversations page in
 * `(deleted_at, id)` desc — the order the trash already
 * used, with id breaking equal-deletion-time ties
 * deterministically. Base64url JSON; no authority — the
 * query still scopes to the caller and trashed rows only.
 */
export interface ConversationTrashCursor {
  /** ISO deletion-time sort key of the last returned row. */
  deletedAt: string;
  /** Unique tie-break id of the last returned row. */
  id: number;
}

export function encodeConversationTrashCursor(cursor: ConversationTrashCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
