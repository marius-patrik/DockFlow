import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  buildActivityFeed,
  normalizeComment,
  type ShareKind,
  shareCardSvg,
} from '@dockflow/plugin-music/functions/music-social';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import {
  musicBlocks,
  musicFollows,
  musicHistory,
  musicPlaylists,
  musicReports,
  musicShareComments,
  musicShareLikes,
  musicShares,
  musicSocialProfiles,
  musicTracks,
} from '@dockflow/client/db/schema';
import { buildActivityFeed } from '@dockflow/client/lib/build-activity-feed';
import type { ShareKind } from '@dockflow/client/lib/music-social';
import { normalizeComment } from '@dockflow/client/lib/normalize-comment';
import { shareCardSvg } from '@dockflow/client/lib/share-card-svg';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import { fetchUpstream } from '../fetch-upstream';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { assertShareAccess } from './assert-share-access';
import { loadShare } from './load-share';
import { shareTracks } from './share-tracks';
import { userNames } from './user-names';

export const musicSocialShareInteractionProcedures = {
  likeShare: protectedProcedure
    .input(z.object({ token: z.string().min(1).max(100), like: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      const row = await loadShare(db, input.token);
      await assertShareAccess(db, row, me);
      if (input.like) {
        await db
          .insert(musicShareLikes)
          .values({ shareId: row.id, userId: me })
          .onConflictDoNothing();
      } else {
        await db
          .delete(musicShareLikes)
          .where(and(eq(musicShareLikes.shareId, row.id), eq(musicShareLikes.userId, me)));
      }
      const likes = await db
        .select()
        .from(musicShareLikes)
        .where(eq(musicShareLikes.shareId, row.id));
      return { likes: likes.length, likedByMe: input.like };
    }),

  commentShare: protectedProcedure
    .input(z.object({ token: z.string().min(1).max(100), body: z.string().min(1).max(500) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      const body = normalizeComment(input.body);
      if (!body) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Empty comment' });
      const row = await loadShare(db, input.token);
      await assertShareAccess(db, row, me);
      const [comment] = await db
        .insert(musicShareComments)
        .values({ shareId: row.id, userId: me, body })
        .returning();
      return { id: comment?.id, body: comment?.body };
    }),

  deleteShareComment: protectedProcedure
    .input(z.object({ commentId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      const [comment] = await db
        .select()
        .from(musicShareComments)
        .where(eq(musicShareComments.id, input.commentId))
        .limit(1);
      if (!comment) throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      const [share] = await db
        .select()
        .from(musicShares)
        .where(eq(musicShares.id, comment.shareId))
        .limit(1);
      if (comment.userId !== me && share?.userId !== me) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not your comment' });
      }
      await db
        .update(musicShareComments)
        .set({ hidden: true })
        .where(eq(musicShareComments.id, comment.id));
      return { hidden: true };
    }),

  reportShare: protectedProcedure
    .input(
      z.object({
        token: z.string().min(1).max(100),
        commentId: z.number().int().positive().nullable().default(null),
        reason: z.string().max(500).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadShare(db, input.token);
      await db.insert(musicReports).values({
        reporterId: ctx.session.user.id,
        shareId: row.id,
        commentId: input.commentId,
        reason: input.reason.trim(),
      });
      return { reported: true };
    }),

  /** Copy a share's track metadata into your library (remote residency;
   *  server audio bytes are never copied) and, for album/playlist
   *  shares, create a playlist from the copies. Existing matches by
   *  ISRC or title+artist are reused, not duplicated. */
  saveSharedToLibrary: protectedProcedure
    .input(z.object({ token: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      const row = await loadShare(db, input.token);
      await assertShareAccess(db, row, me);
      const own = await db.select().from(musicTracks).where(eq(musicTracks.userId, me)).limit(5000);
      const keyOf = (title: string, artist: string) =>
        `${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}`;
      const byKey = new Map(own.map((track) => [keyOf(track.title, track.artist), track.id]));
      const byIsrc = new Map(
        own.filter((track) => track.isrc).map((track) => [track.isrc as string, track.id]),
      );
      const ids: number[] = [];
      let added = 0;
      for (const snapshot of shareTracks(row)) {
        const existing =
          (snapshot.isrc ? byIsrc.get(snapshot.isrc) : undefined) ??
          byKey.get(keyOf(snapshot.title, snapshot.artist));
        if (existing) {
          ids.push(existing);
          continue;
        }
        const [inserted] = await db
          .insert(musicTracks)
          .values({
            userId: me,
            title: snapshot.title,
            artist: snapshot.artist,
            album: snapshot.album,
            durationMs: snapshot.durationMs,
            isrc: snapshot.isrc,
            artworkUrl: snapshot.artworkUrl,
            previewUrl: snapshot.previewUrl,
            genre: snapshot.genre,
            year: snapshot.year,
            residency: 'remote',
            source: 'shared',
          })
          .returning();
        byKey.set(keyOf(snapshot.title, snapshot.artist), inserted?.id);
        ids.push(inserted?.id);
        added++;
      }
      let playlistId: number | null = null;
      if (row.kind !== 'track' && ids.length > 0) {
        const [playlist] = await db
          .insert(musicPlaylists)
          .values({ userId: me, name: row.title, trackIds: ids })
          .returning();
        playlistId = playlist?.id;
      }
      return { added, reused: ids.length - added, playlistId, trackIds: ids };
    }),

  /** 1200×630 PNG share card (artwork + title), base64. Artwork is
   *  fetched through the SSRF-guarded upstream fetcher, best effort. */
  shareCard: protectedProcedure
    .input(z.object({ token: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadShare(db, input.token);
      await assertShareAccess(db, row, ctx.session.user.id);
      let artworkDataUri: string | null = null;
      if (row.artworkUrl && /^https?:\/\//i.test(row.artworkUrl)) {
        try {
          const result = await fetchUpstream(row.artworkUrl, {
            maxBytes: 4 * 1024 * 1024,
            timeoutMs: 10_000,
          });
          if (result.status >= 200 && result.status < 300) {
            const jpeg = await sharp(Buffer.from(result.body))
              .resize(400, 400, { fit: 'cover' })
              .jpeg({ quality: 82 })
              .toBuffer();
            artworkDataUri = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
          }
        } catch (error) {
          ignoreCaughtError(
            'share card in share interaction procedures',
            error,
            'unreadable media is an expected probe outcome',
          );
          artworkDataUri = null;
        }
      }
      const names = await userNames(db, [row.userId]);
      const svg = shareCardSvg({
        title: row.title,
        artist: row.artist,
        album: row.album,
        kind: row.kind as ShareKind,
        ownerName: names.get(row.userId) ?? '',
        startSec: row.startSec,
        artworkDataUri,
      });
      const png = await sharp(Buffer.from(svg)).png().toBuffer();
      return {
        filename: `${row.title.replace(/[^\w\- ]+/g, '').trim() || 'music-share'}-card.png`,
        pngBase64: png.toString('base64'),
      };
    }),

  activityFeed: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      const following = await db.select().from(musicFollows).where(eq(musicFollows.followerId, me));
      const followedIds = following.map((row) => row.followeeId);
      if (followedIds.length === 0) return { entries: [], nextCursor: null, followingCount: 0 };
      const [shares, history, profiles, blocks] = await Promise.all([
        db
          .select()
          .from(musicShares)
          .where(inArray(musicShares.userId, followedIds))
          .orderBy(desc(musicShares.createdAt), desc(musicShares.id)),
        db
          .select()
          .from(musicHistory)
          .where(inArray(musicHistory.userId, followedIds))
          .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id)),
        db
          .select()
          .from(musicSocialProfiles)
          .where(inArray(musicSocialProfiles.userId, followedIds)),
        db.select().from(musicBlocks).where(eq(musicBlocks.userId, me)),
      ]);
      const names = await userNames(db, followedIds);
      const showPlays = new Map(profiles.map((row) => [row.userId, row.showRecentPlays]));
      const entries = buildActivityFeed({
        shares: shares.map((row) => ({
          userId: row.userId,
          userName: names.get(row.userId) ?? '',
          title: row.title,
          artist: row.artist,
          kind: row.kind as ShareKind,
          visibility: row.visibility === 'public' ? 'public' : 'link',
          revoked: row.revoked,
          token: row.token,
          createdAtMs: row.createdAt.getTime(),
        })),
        plays: history.map((row) => ({
          userId: row.userId,
          userName: names.get(row.userId) ?? '',
          title: row.title,
          artist: row.artist,
          playedAtMs: row.playedAt.getTime(),
          showRecentPlays: showPlays.get(row.userId) === true,
        })),
        blockedUserIds: new Set(blocks.map((row) => row.blockedUserId)),
        limit: Number.MAX_SAFE_INTEGER,
      });
      const page = sortedKeysetPage(entries, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'desc',
        keyOf: (entry) => ({
          key: String(entry.atMs).padStart(20, '0'),
          id: `${entry.userId}:${entry.kind}:${entry.title}`,
        }),
      });
      return {
        entries: page.items,
        nextCursor: page.nextCursor,
        followingCount: followedIds.length,
      };
    }),
};
