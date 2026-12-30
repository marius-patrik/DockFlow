import { encodeConversationTrashCursor } from './encode-conversation-trash-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * conversations-trash page (database.md §22). `nextCursor`
 * carries the `(deleted_at, id)` tuple of the last returned
 * row whenever the probe row exists beyond it; an exact fit
 * and an empty page end with `nextCursor: null`. Callers
 * pass rows already filtered to trashed (`deletedAt` set).
 */
export function conversationTrashKeysetPage<Row extends { id: number; deletedAt: Date | null }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last?.deletedAt
        ? encodeConversationTrashCursor({
            deletedAt: last.deletedAt.toISOString(),
            id: last.id,
          })
        : null,
  };
}
