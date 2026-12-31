import { buildRadioQueue } from '@dockflow/client/lib/build-radio-queue';
import { matchNowPlayingArtwork } from '@dockflow/client/lib/match-now-playing-artwork';
import { planStreamRecording } from '@dockflow/client/lib/plan-stream-recording';
import {
  RADIO_MOODS,
  type RadioCandidate,
} from '@dockflow/plugin-music/functions/music-radio-depth';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicTracks } from './db/schema';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/** Music slice 42: seeded radio + ICY artwork + recording plan (auto-MCP). */
async function candidates(userId: string): Promise<RadioCandidate[]> {
  const db = requireDb();
  const rows = await db
    .select({
      id: musicTracks.id,
      title: musicTracks.title,
      artist: musicTracks.artist,
      genre: musicTracks.genre,
      bpm: musicTracks.bpm,
      energy: musicTracks.energy,
      rating: musicTracks.rating,
      favourite: musicTracks.favourite,
      artworkUrl: musicTracks.artworkUrl,
    })
    .from(musicTracks)
    .where(eq(musicTracks.userId, userId))
    .limit(5000);
  return rows;
}
const seedInput = z.object({
  kind: z.enum(['song', 'artist', 'genre', 'mood']),
  seed: z.string().min(1).max(200),
  seedTrackId: z.number().int().optional(),
  limit: z.number().int().min(1).max(100).default(25),
  excludeIds: z.array(z.number().int()).max(500).default([]),
});
export const musicRadioDepthProcedures = {
  radioSeeded: protectedProcedure.input(seedInput).query(async ({ ctx, input }) => {
    const all = await candidates(ctx.session.user.id);
    const seedTrack = input.seedTrackId ? all.find((t) => t.id === input.seedTrackId) : undefined;
    const picks = buildRadioQueue(all, input.kind, input.seed, {
      limit: input.limit,
      excludeIds: input.excludeIds,
      seedTrack,
    });
    return {
      kind: input.kind,
      seed: input.seed,
      moods: Object.keys(RADIO_MOODS),
      picks,
      endless: true,
    };
  }),
  radioNowPlayingArtwork: protectedProcedure
    .input(
      z.object({ artist: z.string().max(200).default(''), title: z.string().max(200).default('') }),
    )
    .query(async ({ ctx, input }) => {
      const match = matchNowPlayingArtwork(
        input.artist,
        input.title,
        await candidates(ctx.session.user.id),
      );
      return { artworkUrl: match?.artworkUrl ?? null, matchedTrackId: match?.id ?? null };
    }),
  radioRecordingPlan: protectedProcedure
    .input(
      z.object({
        stationName: z.string().max(200),
        streamUrl: z.string().max(2000),
        startsAt: z.string().max(64),
        durationMin: z.number().min(1).max(1440),
        format: z.string().max(16).default('mp3'),
      }),
    )
    .query(({ input }) => planStreamRecording(input)),
};
