import { musicHistory, musicPlaylists } from '@dockflow/client/db/schema';
import { dynamicMixCatalogue } from '@dockflow/client/lib/dynamic-mix-catalogue';
import { generateDynamicMix } from '@dockflow/client/lib/generate-dynamic-mix';
import { generateDynamicMixes } from '@dockflow/client/lib/generate-dynamic-mixes';
import {
  DYNAMIC_MIX_KINDS,
  MIX_MOODS,
  type MixOptions,
} from '@dockflow/client/lib/music-dynamic-mixes';
import { normalizePlaylistDetails } from '@dockflow/client/lib/normalize-playlist-details';
import { tasteProfile } from '@dockflow/client/lib/taste-profile';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicHistory, musicPlaylists } from './db/schema';
import { enrichedLibraryTracks } from './music/enriched-library-tracks';
import { ownedTrackIds } from './music/owned-track-ids';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Dynamic mixes (slice 38, .agents/notes/plans/music-dynamic-mixes.md):
 * daily/weekly/on-repeat/repeat-rewind/discover/release-radar/blend/
 * time-capsule/mood/smart-shuffle generated server-side from the
 * caller's library + history. All auto-projected as MCP tools.
 */

const mixOptionsInput = z.object({
  limit: z.number().int().min(1).max(100).optional(),
  seed: z.string().max(100).optional(),
  followedArtists: z.array(z.string().max(200)).max(200).optional(),
  blendArtists: z
    .array(
      z.union([
        z.string().max(200),
        z.object({ artist: z.string().max(200), weight: z.number().min(0).max(1000) }),
      ]),
    )
    .max(200)
    .optional(),
  mood: z.enum(MIX_MOODS).optional(),
  decade: z.number().int().min(1900).max(2100).optional(),
  seedTrackId: z.number().int().optional(),
  externalCandidates: z
    .array(
      z.object({
        title: z.string().max(500),
        artist: z.string().max(500),
        album: z.string().max(500).optional(),
        year: z.number().int().nullable().optional(),
        source: z.string().max(100),
        ref: z.string().max(1000),
      }),
    )
    .max(200)
    .optional(),
});

async function loadMixInputs(userId: string) {
  const db = requireDb();
  const [tracks, history] = await Promise.all([
    enrichedLibraryTracks(userId),
    db
      .select({ trackId: musicHistory.trackId, playedAt: musicHistory.playedAt })
      .from(musicHistory)
      .where(eq(musicHistory.userId, userId))
      .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
      .limit(10000),
  ]);
  return { tracks, history };
}

function withTracks<T extends { trackIds: number[] }>(
  mix: T,
  tracks: Awaited<ReturnType<typeof enrichedLibraryTracks>>,
) {
  const byId = new Map(tracks.map((track) => [track.id, track]));
  return {
    ...mix,
    tracks: mix.trackIds.map((id) => byId.get(id)).filter((track) => track !== undefined),
  };
}

export const musicDynamicMixProcedures = {
  dynamicMixCatalogue: protectedProcedure.query(() => ({
    kinds: dynamicMixCatalogue(),
    moods: MIX_MOODS,
  })),
  dynamicMixes: protectedProcedure
    .input(mixOptionsInput.optional())
    .query(async ({ ctx, input }) => {
      const { tracks, history } = await loadMixInputs(ctx.session.user.id);
      const mixes = generateDynamicMixes(tracks, history, (input ?? {}) as MixOptions);
      return mixes.map((mix) => withTracks(mix, tracks));
    }),
  dynamicMix: protectedProcedure
    .input(mixOptionsInput.extend({ kind: z.enum(DYNAMIC_MIX_KINDS) }))
    .query(async ({ ctx, input }) => {
      const { tracks, history } = await loadMixInputs(ctx.session.user.id);
      const { kind, ...options } = input;
      return withTracks(generateDynamicMix(kind, tracks, history, options as MixOptions), tracks);
    }),
  tasteProfile: protectedProcedure.query(async ({ ctx }) => {
    const { tracks, history } = await loadMixInputs(ctx.session.user.id);
    return tasteProfile(tracks, history);
  }),
  saveDynamicMix: protectedProcedure
    .input(
      mixOptionsInput.extend({
        kind: z.enum(DYNAMIC_MIX_KINDS),
        name: z.string().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const { tracks, history } = await loadMixInputs(ctx.session.user.id);
      const { kind, name, ...options } = input;
      const mix = generateDynamicMix(kind, tracks, history, options as MixOptions);
      const trackIds = await ownedTrackIds(ctx.session.user.id, mix.trackIds);
      const details = normalizePlaylistDetails({
        description: `${mix.subtitle} (seed ${mix.seed})`,
        folder: 'Mixes',
      });
      const [row] = await db
        .insert(musicPlaylists)
        .values({
          userId: ctx.session.user.id,
          name: name ?? `${mix.title} ${mix.generatedFor}`,
          trackIds,
          kind: 'manual',
          details,
        })
        .returning();
      return { playlist: row, mix: withTracks(mix, tracks) };
    }),
};
