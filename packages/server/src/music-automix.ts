import { musicPlaylists, musicTracks } from '@dockflow/client/db/schema';
import { harmonicNext } from '@dockflow/client/lib/harmonic-next';
import type { AutomixTrack } from '@dockflow/client/lib/music-automix';
import { planAutomix } from '@dockflow/client/lib/plan-automix';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 12: automix / harmonic mixing (.agents/notes/plans/music-app.md).
 * Orders analysed library tracks into a DJ-style set (Camelot key,
 * folded BPM, energy arc, loudness) with a crossfade plan per
 * transition, ranks harmonic next-track candidates, and saves a plan
 * as a playlist. Pure logic in `packages/client/src/lib/music-automix.ts`; every
 * procedure auto-projects as an MCP tool.
 */

type TrackRow = typeof musicTracks.$inferSelect;

function toAutomixTrack(row: TrackRow): AutomixTrack {
  const analysis = row.analysis as {
    camelot?: string | null;
    introSilenceSec?: number;
    outroSilenceSec?: number;
  } | null;
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    bpm: row.bpm,
    musicalKey: analysis?.camelot ?? row.musicalKey,
    energy: row.energy,
    loudnessLufs: row.loudnessLufs,
    durationMs: row.durationMs,
    favourite: row.favourite,
    rating: row.rating,
    introSilenceSec: analysis?.introSilenceSec ?? null,
    outroSilenceSec: analysis?.outroSilenceSec ?? null,
  };
}

async function libraryAutomixTracks(userId: string): Promise<AutomixTrack[]> {
  const db = requireDb();
  const rows = await db
    .select()
    .from(musicTracks)
    .where(eq(musicTracks.userId, userId))
    .limit(2000);
  return rows.map(toAutomixTrack);
}

const arcInput = z.enum(['flat', 'build', 'peak', 'cooldown']).default('build');

export const musicAutomixProcedures = {
  automixPlan: protectedProcedure
    .input(
      z.object({
        seedTrackId: z.number().int().nullable().default(null),
        length: z.number().int().min(2).max(200).default(20),
        arc: arcInput,
        artistSpacing: z.number().int().min(0).max(10).default(3),
        analysedOnly: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      let tracks = await libraryAutomixTracks(ctx.session.user.id);
      if (input.analysedOnly) tracks = tracks.filter((track) => track.bpm && track.musicalKey);
      const plan = planAutomix(tracks, {
        seedId: input.seedTrackId,
        length: input.length,
        arc: input.arc,
        artistSpacing: input.artistSpacing,
      });
      return {
        ...plan,
        analysedTracks: tracks.filter((track) => track.bpm && track.musicalKey).length,
        libraryTracks: tracks.length,
      };
    }),
  harmonicNext: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        limit: z.number().int().min(1).max(50).default(10),
      }),
    )
    .query(async ({ ctx, input }) => {
      const tracks = await libraryAutomixTracks(ctx.session.user.id);
      const seed = tracks.find((track) => track.id === input.trackId);
      if (!seed) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      return harmonicNext(seed, tracks, input.limit);
    }),
  automixSavePlaylist: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(200),
        trackIds: z.array(z.number().int()).min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const db = requireDb();
      const owned = await db
        .select({ id: musicTracks.id })
        .from(musicTracks)
        .where(
          and(
            eq(musicTracks.userId, userId),
            inArray(musicTracks.id, [...new Set(input.trackIds)]),
          ),
        );
      const ownedIds = new Set(owned.map((row) => row.id));
      const trackIds = input.trackIds.filter((id) => ownedIds.has(id));
      if (!trackIds.length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No owned tracks in plan' });
      const [playlist] = await db
        .insert(musicPlaylists)
        .values({ userId, name: input.name.trim(), trackIds, kind: 'manual' })
        .returning();
      return playlist;
    }),
};
