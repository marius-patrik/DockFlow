import { musicHistory, musicPlaylists, musicTracks } from '@dockflow/client/db/schema';
import { artistTopTracks } from '@dockflow/client/lib/artist-top-tracks';
import { audioFeatureNeighbours } from '@dockflow/client/lib/audio-feature-neighbours';
import { buildHomeSections } from '@dockflow/client/lib/build-home-sections';
import type {
  DiscoveryPlay,
  DiscoveryPlaylist,
  DiscoveryTrack,
} from '@dockflow/client/lib/music-discovery';
import { recommendTracks } from '@dockflow/client/lib/recommend-tracks';
import { searchMusicLibrary } from '@dockflow/client/lib/search-music-library';
import { similarArtists } from '@dockflow/client/lib/similar-artists';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 15: global search + discovery (.agents/notes/plans/music-app.md).
 * Typo-tolerant ranked search across the owned library (tracks, albums,
 * artists, playlists) with genre/year/lossless/source filters, browse
 * home sections, a local recommendation engine with explanations,
 * similar artists, artist top tracks and audio-feature neighbours.
 * Pure logic in `packages/client/src/lib/music-discovery.ts`; every procedure
 * auto-projects as an MCP tool. Lyrics text is not stored locally, so
 * lyric-line search stays with the catalogue/lyrics surface.
 */

type TrackRow = typeof musicTracks.$inferSelect;

export function toDiscoveryTrack(row: TrackRow): DiscoveryTrack {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    albumArtist: row.albumArtist,
    composer: row.composer,
    genre: row.genre,
    year: row.year,
    format: row.format,
    source: row.source,
    residency: row.residency,
    favourite: row.favourite,
    rating: row.rating,
    bpm: row.bpm,
    musicalKey: row.musicalKey,
    energy: row.energy,
    danceability: row.danceability,
    valence: row.valence,
    loudnessLufs: row.loudnessLufs,
    artworkUrl: row.artworkUrl,
    durationMs: row.durationMs,
    createdAtMs: row.createdAt.getTime(),
  };
}

async function loadLibrary(userId: string): Promise<{
  tracks: DiscoveryTrack[];
  playlists: DiscoveryPlaylist[];
  plays: DiscoveryPlay[];
}> {
  const db = requireDb();
  const [trackRows, playlistRows, historyRows] = await Promise.all([
    db.select().from(musicTracks).where(eq(musicTracks.userId, userId)).limit(5000),
    db.select().from(musicPlaylists).where(eq(musicPlaylists.userId, userId)).limit(500),
    db
      .select()
      .from(musicHistory)
      .where(eq(musicHistory.userId, userId))
      .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
      .limit(5000),
  ]);
  return {
    tracks: trackRows.map(toDiscoveryTrack),
    playlists: playlistRows.map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      trackIds: Array.isArray(row.trackIds)
        ? (row.trackIds as unknown[]).filter((id): id is number => typeof id === 'number')
        : [],
    })),
    plays: historyRows.map((row) => ({
      trackId: row.trackId,
      title: row.title,
      artist: row.artist,
      playedAtMs: row.playedAt.getTime(),
    })),
  };
}

export const musicDiscoveryProcedures = {
  globalSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().max(200).default(''),
        types: z
          .array(z.enum(['track', 'album', 'artist', 'playlist']))
          .max(4)
          .default([]),
        genre: z.string().max(200).default(''),
        yearFrom: z.number().int().min(1000).max(9999).nullable().default(null),
        yearTo: z.number().int().min(1000).max(9999).nullable().default(null),
        losslessOnly: z.boolean().default(false),
        source: z.string().max(100).default(''),
        limit: z.number().int().min(1).max(100).default(25),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { tracks, playlists } = await loadLibrary(ctx.session.user.id);
      return searchMusicLibrary(tracks, playlists, input.query, {
        types: input.types.length ? input.types : undefined,
        genre: input.genre || undefined,
        yearFrom: input.yearFrom,
        yearTo: input.yearTo,
        losslessOnly: input.losslessOnly,
        source: input.source || undefined,
        limit: input.limit,
      });
    }),
  home: protectedProcedure
    .input(z.object({ sectionSize: z.number().int().min(1).max(50).default(12) }))
    .query(async ({ ctx, input }) => {
      const { tracks, plays } = await loadLibrary(ctx.session.user.id);
      return {
        ...buildHomeSections(tracks, plays, { sectionSize: input.sectionSize }),
        libraryTracks: tracks.length,
        totalPlays: plays.length,
      };
    }),
  recommendations: protectedProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(100).default(20),
        excludeTrackIds: z.array(z.number().int()).max(500).default([]),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { tracks, plays } = await loadLibrary(ctx.session.user.id);
      return recommendTracks(tracks, plays, {
        limit: input.limit,
        excludeTrackIds: input.excludeTrackIds,
      });
    }),
  similarArtists: protectedProcedure
    .input(
      z.object({
        artist: z.string().min(1).max(500),
        limit: z.number().int().min(1).max(50).default(10),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { tracks } = await loadLibrary(ctx.session.user.id);
      return similarArtists(tracks, input.artist, input.limit);
    }),
  artistTopTracks: protectedProcedure
    .input(
      z.object({
        artist: z.string().min(1).max(500),
        limit: z.number().int().min(1).max(50).default(10),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { tracks, plays } = await loadLibrary(ctx.session.user.id);
      return artistTopTracks(tracks, plays, input.artist, input.limit);
    }),
  audioNeighbours: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        limit: z.number().int().min(1).max(50).default(12),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { tracks } = await loadLibrary(ctx.session.user.id);
      return audioFeatureNeighbours(tracks, input.trackId, input.limit);
    }),
};
