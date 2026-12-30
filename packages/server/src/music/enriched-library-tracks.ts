import { musicHistory, musicTracks } from '@dockflow/client/db/schema';
import { desc, eq } from 'drizzle-orm';
import { requireDb } from '../require-db';

/** Library tracks enriched with play count + last played (smart rules). */
export async function enrichedLibraryTracks(userId: string) {
  const db = requireDb();
  const [tracks, history] = await Promise.all([
    db.select().from(musicTracks).where(eq(musicTracks.userId, userId)),
    db
      .select()
      .from(musicHistory)
      .where(eq(musicHistory.userId, userId))
      .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
      .limit(5000),
  ]);
  const plays = new Map<number, number>();
  const lastPlayed = new Map<number, Date>();
  for (const entry of history) {
    if (entry.trackId == null) continue;
    plays.set(entry.trackId, (plays.get(entry.trackId) ?? 0) + 1);
    if (!lastPlayed.has(entry.trackId)) lastPlayed.set(entry.trackId, entry.playedAt);
  }
  return tracks.map((track) => ({
    ...track,
    plays: plays.get(track.id) ?? 0,
    lastPlayedAt: lastPlayed.get(track.id) ?? null,
  }));
}
