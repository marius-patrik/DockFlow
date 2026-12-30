import { musicHistory, musicPlaylists, musicTracks } from '@dockflow/client/db/schema';
import { exportTrackList } from '@dockflow/client/lib/export-track-list';
import { filterMusicHistory } from '@dockflow/client/lib/filter-music-history';
import { libraryStatistics } from '@dockflow/client/lib/library-statistics';
import { musicListeningStats } from '@dockflow/client/lib/music-listening-stats';
import { MUSIC_STATS_PERIODS } from '@dockflow/client/lib/music-stats';
import { rankByPlays } from '@dockflow/client/lib/rank-by-plays';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { resolvedPlaylistTrackIds } from './resolved-playlist-track-ids';

/** Listening statistics and library/playlist export procedures. */
export const musicStatisticsProcedures = {
  statistics: protectedProcedure
    .input(z.object({ period: z.enum(MUSIC_STATS_PERIODS).default('all') }).optional())
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const period = input?.period ?? 'all';
      const [tracks, history] = await Promise.all([
        db.select().from(musicTracks).where(eq(musicTracks.userId, ctx.session.user.id)),
        db
          .select()
          .from(musicHistory)
          .where(eq(musicHistory.userId, ctx.session.user.id))
          .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
          .limit(20000),
      ]);
      const scoped = filterMusicHistory(history, { period });
      const plays = new Map<number, number>();
      for (const entry of scoped) {
        if (entry.trackId != null) plays.set(entry.trackId, (plays.get(entry.trackId) ?? 0) + 1);
      }
      return {
        ...libraryStatistics(tracks),
        totalPlays: scoped.length,
        listening: musicListeningStats(history, tracks, period),
        mostPlayed: rankByPlays(tracks, plays, 20).map(({ track, plays: count }) => ({
          track,
          plays: count,
        })),
        recentlyPlayed: history.slice(0, 20),
        recentlyAdded: [...tracks]
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 20),
      };
    }),
  exportLibrary: protectedProcedure
    .input(z.object({ format: z.enum(['m3u8', 'csv', 'json']).default('json') }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const tracks = await db
        .select()
        .from(musicTracks)
        .where(eq(musicTracks.userId, ctx.session.user.id));
      return {
        filename: `dockflow-library.${input.format}`,
        content: exportTrackList(tracks, input.format, 'Dockflow library'),
      };
    }),
  exportPlaylist: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        format: z.enum(['m3u8', 'csv', 'json']).default('m3u8'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [playlist] = await db
        .select()
        .from(musicPlaylists)
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)))
        .limit(1);
      if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      const ids = await resolvedPlaylistTrackIds(ctx.session.user.id, playlist);
      const tracks = ids.length
        ? await db
            .select()
            .from(musicTracks)
            .where(and(eq(musicTracks.userId, ctx.session.user.id), inArray(musicTracks.id, ids)))
        : [];
      const byId = new Map(tracks.map((track) => [track.id, track]));
      const ordered = ids
        .map((id) => byId.get(id))
        .filter((track): track is NonNullable<typeof track> => Boolean(track));
      return {
        filename: `${playlist.name.replace(/[^\w-]+/g, '-')}.${input.format}`,
        content: exportTrackList(ordered, input.format, playlist.name),
      };
    }),
};
