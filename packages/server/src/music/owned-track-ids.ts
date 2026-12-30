import { musicTracks } from '@dockflow/client/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import { requireDb } from '../require-db';

/** Keep only ids the account owns, preserving order and duplicates. */
export async function ownedTrackIds(userId: string, ids: number[]): Promise<number[]> {
  if (!ids.length) return [];
  const db = requireDb();
  const rows = await db
    .select({ id: musicTracks.id })
    .from(musicTracks)
    .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, [...new Set(ids)])));
  const owned = new Set(rows.map((row) => row.id));
  return ids.filter((id) => owned.has(id));
}
