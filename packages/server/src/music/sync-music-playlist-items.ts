import { orderKeysForCount } from '@dockflow/client/db/order-key';
import { musicPlaylistItems, musicTracks } from '@dockflow/client/db/schema';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

/**
 * Playlist membership promotion (database.md §3): mirror a manual
 * playlist's JSONB `track_ids` into `music_playlist_items` join rows so
 * membership is queryable (and FK-integrity-bearing) instead of only
 * inside JSON. The JSONB array stays the ordered read cache; the join
 * rows are the projection, ordered by fractional `order_key`
 * (spread keys on rewrite; single-row moves mint midpoints).
 * Duplicate ids keep their first position
 * (the join table is unique per playlist+track); ids whose track no
 * longer exists are dropped rather than violating the FK. Safe to call
 * after any playlist write and as a reconcile/rebuild for rows written
 * before the projection existed. Accepts the db handle or a transaction.
 */

const trackIdsSchema = z.array(z.number().int().positive()).max(10_000);

type PlaylistItemsDb = {
  select: (fields: { id: typeof musicTracks.id }) => {
    from: (table: typeof musicTracks) => {
      where: (condition: unknown) => Promise<Array<{ id: number }>>;
    };
  };
  delete: (table: typeof musicPlaylistItems) => {
    where: (condition: unknown) => Promise<unknown>;
  };
  insert: (table: typeof musicPlaylistItems) => {
    values: (
      rows: Array<{ playlistId: number; trackId: number; orderKey: string }>,
    ) => Promise<unknown>;
  };
};

export async function syncMusicPlaylistItems(
  db: PlaylistItemsDb,
  playlistId: number,
  storedTrackIds: unknown,
): Promise<number> {
  const parsed = trackIdsSchema.safeParse(storedTrackIds);
  const requested = parsed.success ? [...new Set(parsed.data)] : [];
  await db.delete(musicPlaylistItems).where(eq(musicPlaylistItems.playlistId, playlistId));
  if (requested.length === 0) return 0;
  const existing = await db
    .select({ id: musicTracks.id })
    .from(musicTracks)
    .where(inArray(musicTracks.id, requested));
  const existingIds = new Set(existing.map((row) => row.id));
  const kept = requested.filter((trackId) => existingIds.has(trackId));
  const orderKeys = orderKeysForCount(kept.length);
  const rows = kept.map((trackId, index) => ({
    playlistId,
    trackId,
    orderKey: orderKeys[index] as string,
  }));
  if (rows.length > 0) await db.insert(musicPlaylistItems).values(rows);
  return rows.length;
}
