import { orderKeysForCount } from '@dockflow/client/db/order-key';
import { videoLibraryItems, videoPlaylistItems } from '@dockflow/client/db/schema';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

/**
 * Playlist membership promotion (database.md §3): mirror a video
 * playlist's JSONB `item_ids` into `video_playlist_items` join rows so
 * membership is queryable (and FK-integrity-bearing) instead of only
 * inside JSON. The JSONB array stays the ordered read cache; the join
 * rows are the projection. Duplicate ids keep their first position
 * (the join table is unique per playlist+item); ids whose item no
 * longer exists are dropped rather than violating the FK. Safe to call
 * after any playlist write and as a reconcile/rebuild for rows written
 * before the projection existed. Accepts the db handle or a transaction.
 */

const itemIdsSchema = z.array(z.number().int().positive()).max(10_000);

type PlaylistItemsDb = {
  select: (fields: { id: typeof videoLibraryItems.id }) => {
    from: (table: typeof videoLibraryItems) => {
      where: (condition: unknown) => Promise<Array<{ id: number }>>;
    };
  };
  delete: (table: typeof videoPlaylistItems) => {
    where: (condition: unknown) => Promise<unknown>;
  };
  insert: (table: typeof videoPlaylistItems) => {
    values: (
      rows: Array<{ playlistId: number; itemId: number; orderKey: string }>,
    ) => Promise<unknown>;
  };
};

export async function syncVideoPlaylistItems(
  db: PlaylistItemsDb,
  playlistId: number,
  storedItemIds: unknown,
): Promise<number> {
  const parsed = itemIdsSchema.safeParse(storedItemIds);
  const requested = parsed.success ? [...new Set(parsed.data)] : [];
  await db.delete(videoPlaylistItems).where(eq(videoPlaylistItems.playlistId, playlistId));
  if (requested.length === 0) return 0;
  const existing = await db
    .select({ id: videoLibraryItems.id })
    .from(videoLibraryItems)
    .where(inArray(videoLibraryItems.id, requested));
  const existingIds = new Set(existing.map((row) => row.id));
  const kept = requested.filter((itemId) => existingIds.has(itemId));
  const orderKeys = orderKeysForCount(kept.length);
  const rows = kept.map((itemId, index) => ({
    playlistId,
    itemId,
    orderKey: orderKeys[index] as string,
  }));
  if (rows.length > 0) await db.insert(videoPlaylistItems).values(rows);
  return rows.length;
}
