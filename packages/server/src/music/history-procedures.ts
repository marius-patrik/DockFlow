import { musicHistory, userSettings } from '@dockflow/client/db/schema';
import { exportMusicHistory } from '@dockflow/client/lib/export-music-history';
import { filterMusicHistory } from '@dockflow/client/lib/filter-music-history';
import { MUSIC_STATS_PERIODS } from '@dockflow/client/lib/music-stats';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, gte, lt } from 'drizzle-orm';
import { z } from 'zod';
import { emitMusicAutomationEvent } from '../music-automation';
import { musicHistoryKeysetPage } from '../music-history-keyset-page';
import { musicHistoryWhere } from '../music-history-where';
import { protectedProcedure, requireDb } from '../procedure';
import { requireMusicHistoryCursor } from '../require-music-history-cursor';
import { submitScrobbles } from '../scrobble/submit-scrobbles';

/** Play recording, history listing/export/deletion procedures. */
export const musicHistoryProcedures = {
  recordPlay: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int().nullable().default(null),
        title: z.string().min(1).max(500),
        artist: z.string().max(500).default(''),
        album: z.string().max(500).default(''),
        artworkUrl: z.string().max(2000).nullable().default(null),
        contextLabel: z.string().max(200).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(musicHistory)
        .values({ userId: ctx.session.user.id, ...input })
        .returning();
      if (row) {
        emitMusicAutomationEvent(ctx.session.user.id, 'track.change', {
          trackId: row.trackId,
          title: row.title,
          artist: row.artist,
          album: row.album,
          contextLabel: row.contextLabel,
        });
      }
      // Scrobble to connected services (Keychain service keys) unless
      // the account turned it off (music.scrobble, default on).
      // Private listening never reaches recordPlay. Results ride the
      // response; a failed scrobble never fails history recording.
      const [settingsRow] = await db
        .select({ data: userSettings.data })
        .from(userSettings)
        .where(eq(userSettings.userId, ctx.session.user.id))
        .limit(1);
      const settings = (settingsRow?.data ?? {}) as Record<string, unknown>;
      const scrobble =
        settings['music.scrobble'] === false
          ? []
          : await submitScrobbles(ctx.session.user.id, {
              title: input.title,
              artist: input.artist,
              album: input.album,
              timestampSec: Math.floor((row?.playedAt.getTime() ?? Date.now()) / 1000),
            });
      return row ? { ...row, scrobble } : row;
    }),
  history: protectedProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(500).default(50),
          cursor: z.string().min(1).max(512).optional(),
          query: z.string().max(200).default(''),
          period: z.enum(MUSIC_STATS_PERIODS).default('all'),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // True SQL keyset on (played_at, id) desc (database.md §22):
      // owner/period/search/cursor all narrow in SQL before the
      // limit+1 probe, so history past any fetch cap stays
      // reachable and concurrent plays cannot shift a page.
      const db = requireDb();
      const limit = input?.limit ?? 50;
      const rows = await db
        .select()
        .from(musicHistory)
        .where(
          musicHistoryWhere({
            userId: ctx.session.user.id,
            query: input?.query ?? '',
            period: input?.period ?? 'all',
            now: Date.now(),
            cursor: requireMusicHistoryCursor(input?.cursor),
          }),
        )
        .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
        .limit(limit + 1);
      return musicHistoryKeysetPage(rows, limit);
    }),
  exportHistory: protectedProcedure
    .input(
      z.object({
        format: z.enum(['csv', 'json']).default('json'),
        query: z.string().max(200).default(''),
        period: z.enum(MUSIC_STATS_PERIODS).default('all'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicHistory)
        .where(eq(musicHistory.userId, ctx.session.user.id))
        .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
        .limit(20000);
      const scoped = filterMusicHistory(rows, { period: input.period, query: input.query });
      return {
        filename: `dockflow-history.${input.format}`,
        count: scoped.length,
        content: exportMusicHistory(scoped, input.format),
      };
    }),
  deleteHistory: protectedProcedure
    .input(
      z.object({
        scope: z.enum(['all', 'before', 'range']),
        before: z.string().datetime().optional(),
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      let condition = eq(musicHistory.userId, userId);
      if (input.scope === 'before') {
        if (!input.before) throw new TRPCError({ code: 'BAD_REQUEST', message: 'before required' });
        condition = and(condition, lt(musicHistory.playedAt, new Date(input.before))) ?? condition;
      }
      if (input.scope === 'range') {
        if (!input.from || !input.to) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'from and to required' });
        }
        condition =
          and(
            condition,
            gte(musicHistory.playedAt, new Date(input.from)),
            lt(musicHistory.playedAt, new Date(input.to)),
          ) ?? condition;
      }
      const deleted = await db
        .delete(musicHistory)
        .where(condition)
        .returning({ id: musicHistory.id });
      return { deleted: deleted.length };
    }),
};
