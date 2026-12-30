import { orderKeyBetween } from '@dockflow/client/db/order-key';

/**
 * Plan a single-row playlist move (database.md §1 fractional order
 * keys): given the playlist's items in `order_key` order, the item
 * being moved and the item it should land before (`null` = end),
 * mint the midpoint key between its new neighbours. Only the moved
 * row's key changes — no sibling is renumbered. `orderedIds` is the
 * full new order, for refreshing the JSONB read cache
 * (`track_ids`/`item_ids`) in the same write.
 *
 * Returns null when the move is a no-op (already in place) or the
 * moving/before item is not in the list; the caller decides whether
 * that is an error. Throws only when neighbours are too close for a
 * midpoint within the key-length cap — the caller rebalances by
 * rewriting spread keys (`orderKeysForCount` via the sync writer).
 */
export function planPlaylistMove(
  items: readonly { id: number; orderKey: string }[],
  movingId: number,
  beforeId: number | null,
): { orderKey: string; orderedIds: number[] } | null {
  const movingIndex = items.findIndex((item) => item.id === movingId);
  if (movingIndex < 0) return null;
  if (beforeId === movingId) return null;
  const rest = items.filter((item) => item.id !== movingId);
  const insertAt = beforeId === null ? rest.length : rest.findIndex((item) => item.id === beforeId);
  if (insertAt < 0) return null;
  if (insertAt === movingIndex) return null;
  const beforeKey = insertAt > 0 ? (rest[insertAt - 1] as { orderKey: string }).orderKey : null;
  const afterKey =
    insertAt < rest.length ? (rest[insertAt] as { orderKey: string }).orderKey : null;
  const orderKey = orderKeyBetween(beforeKey, afterKey);
  const orderedIds = rest.map((item) => item.id);
  orderedIds.splice(insertAt, 0, movingId);
  return { orderKey, orderedIds };
}
