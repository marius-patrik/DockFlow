import { randomBytes } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import { user } from '../db/auth-schema';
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
} from '../db/schema';
import {
  buildActivityFeed,
  buildShareLink,
  clampStartSec,
  isShareToken,
  normalizeComment,
  parseSocialPrivacy,
  type ShareKind,
  type SharedTrackSnapshot,
  shareAccess,
  shareCardSvg,
  topArtists,
} from '../lib/music-social';
import { evaluateSmartPlaylist, parseSmartPlaylistRules } from '../lib/music-smart-playlist';
import { fetchUpstream } from './fetch-upstream';
import { protectedProcedure, requireDb } from './procedure';

/**
 * Music slice 17: social & sharing (docs/plans/music-app.md).
 * Per-surface privacy profile (everything defaults private), share
 * links for tracks/albums/playlists with start-at timestamps, expiry
 * and revocation, share-card PNG generation, follows + activity feed,
 * likes/comments/reports on shares, blocks, and save-shared-to-library
 * (metadata copy only — audio bytes never move through a share).
 * Pure logic in `src/lib/music-social.ts`; every procedure
 * auto-projects as an MCP tool.
 */

type Db = ReturnType<typeof requireDb>;
type ShareRow = typeof musicShares.$inferSelect;
type TrackRow = typeof musicTracks.$inferSelect;

function snapshotTrack(row: TrackRow): SharedTrackSnapshot {
  return {
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationMs: row.durationMs,
    isrc: row.isrc,
    artworkUrl: row.artworkUrl,
    previewUrl: row.previewUrl,
    genre: row.genre,
    year: row.year,
  };
}

function shareTracks(row: ShareRow): SharedTrackSnapshot[] {
  return Array.isArray(row.tracks) ? (row.tracks as SharedTrackSnapshot[]) : [];
}

async function privacyOf(db: Db, userId: string) {
  const [row] = await db
    .select()
    .from(musicSocialProfiles)
    .where(eq(musicSocialProfiles.userId, userId))
    .limit(1);
  return parseSocialPrivacy(row ?? null);
}

async function blockedPair(db: Db, a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const rows = await db
    .select()
    .from(musicBlocks)
    .where(
      or(
        and(eq(musicBlocks.userId, a), eq(musicBlocks.blockedUserId, b)),
        and(eq(musicBlocks.userId, b), eq(musicBlocks.blockedUserId, a)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function loadShare(db: Db, token: string): Promise<ShareRow> {
  if (!isShareToken(token)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a share link' });
  }
  const [row] = await db
    .select()
    .from(musicShares)
    .where(eq(musicShares.token, token))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Share not found' });
  return row;
}

async function assertShareAccess(db: Db, row: ShareRow, viewerId: string) {
  const access = shareAccess({
    ownerId: row.userId,
    viewerId,
    visibility: row.visibility === 'public' ? 'public' : 'link',
    revoked: row.revoked,
    expiresAtMs: row.expiresAt?.getTime() ?? null,
    nowMs: Date.now(),
    blockedEitherWay: await blockedPair(db, row.userId, viewerId),
    viaToken: true,
  });
  if (access !== 'ok') {
    throw new TRPCError({
      code: access === 'blocked' ? 'FORBIDDEN' : 'NOT_FOUND',
      message:
        access === 'revoked'
          ? 'This share was revoked by its owner'
          : access === 'expired'
            ? 'This share link has expired'
            : 'Share not available',
    });
  }
}

async function userNames(db: Db, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, unique));
  return new Map(rows.map((row) => [row.id, row.name]));
}

function publicShare(row: ShareRow, ownerName: string) {
  return {
    token: row.token,
    kind: row.kind as ShareKind,
    title: row.title,
    artist: row.artist,
    album: row.album,
    artworkUrl: row.artworkUrl,
    startSec: row.startSec,
    trackCount: shareTracks(row).length,
    visibility: row.visibility,
    revoked: row.revoked,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    ownerId: row.userId,
    ownerName,
    link: buildShareLink(row.token, row.startSec),
  };
}

const privacyInput = z.object({
  profilePublic: z.boolean(),
  showTopArtists: z.boolean(),
  showRecentPlays: z.boolean(),
  showPublicPlaylists: z.boolean(),
  bio: z.string().max(280),
});

export const musicSocialProcedures = {
  socialProfile: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const me = ctx.session.user.id;
    const [privacy, followers, following, shares] = await Promise.all([
      privacyOf(db, me),
      db.select().from(musicFollows).where(eq(musicFollows.followeeId, me)),
      db.select().from(musicFollows).where(eq(musicFollows.followerId, me)),
      db.select().from(musicShares).where(eq(musicShares.userId, me)),
    ]);
    return {
      ...privacy,
      name: ctx.session.user.name,
      followerCount: followers.length,
      followingCount: following.length,
      shareCount: shares.filter((share) => !share.revoked).length,
    };
  }),

  updateSocialProfile: protectedProcedure
    .input(privacyInput)
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const values = { ...parseSocialPrivacy(input), updatedAt: new Date() };
      await db
        .insert(musicSocialProfiles)
        .values({ userId: ctx.session.user.id, ...values })
        .onConflictDoUpdate({ target: musicSocialProfiles.userId, set: values });
      return values;
    }),

  /** Other accounts on this Dockflow, with follow/block state. Names
   *  and avatars only — profile contents stay behind privacy flags. */
  socialDirectory: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const me = ctx.session.user.id;
    const [accounts, following, blocked, profiles] = await Promise.all([
      db
        .select({ id: user.id, name: user.name, image: user.image })
        .from(user)
        .limit(200),
      db.select().from(musicFollows).where(eq(musicFollows.followerId, me)),
      db.select().from(musicBlocks).where(eq(musicBlocks.userId, me)),
      db.select().from(musicSocialProfiles),
    ]);
    const followingIds = new Set(following.map((row) => row.followeeId));
    const blockedIds = new Set(blocked.map((row) => row.blockedUserId));
    const publicIds = new Set(
      profiles.filter((row) => row.profilePublic).map((row) => row.userId),
    );
    return accounts
      .filter((account) => account.id !== me)
      .map((account) => ({
        ...account,
        following: followingIds.has(account.id),
        blocked: blockedIds.has(account.id),
        profilePublic: publicIds.has(account.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }),

  socialProfilePage: protectedProcedure
    .input(z.object({ userId: z.string().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      const target = input.userId;
      const [account] = await db
        .select({ id: user.id, name: user.name, image: user.image })
        .from(user)
        .where(eq(user.id, target))
        .limit(1);
      if (!account) throw new TRPCError({ code: 'NOT_FOUND', message: 'Account not found' });
      const privacy = await privacyOf(db, target);
      const isSelf = target === me;
      const blocked = await blockedPair(db, me, target);
      const visible = isSelf || (privacy.profilePublic && !blocked);
      const [followers, following, myFollow] = await Promise.all([
        db.select().from(musicFollows).where(eq(musicFollows.followeeId, target)),
        db.select().from(musicFollows).where(eq(musicFollows.followerId, target)),
        db
          .select()
          .from(musicFollows)
          .where(and(eq(musicFollows.followerId, me), eq(musicFollows.followeeId, target)))
          .limit(1),
      ]);
      const base = {
        ...account,
        bio: visible ? privacy.bio : '',
        profilePublic: privacy.profilePublic,
        followerCount: followers.length,
        followingCount: following.length,
        isFollowing: myFollow.length > 0,
        blocked,
        isSelf,
      };
      if (!visible) {
        return { ...base, topArtists: [], recentPlays: [], publicPlaylists: [] };
      }
      const [history, shares] = await Promise.all([
        db
          .select()
          .from(musicHistory)
          .where(eq(musicHistory.userId, target))
          .orderBy(desc(musicHistory.playedAt))
          .limit(500),
        db
          .select()
          .from(musicShares)
          .where(eq(musicShares.userId, target))
          .orderBy(desc(musicShares.createdAt))
          .limit(100),
      ]);
      return {
        ...base,
        topArtists:
          isSelf || privacy.showTopArtists ? topArtists(history, 10) : [],
        recentPlays:
          isSelf || privacy.showRecentPlays
            ? history.slice(0, 20).map((row) => ({
                title: row.title,
                artist: row.artist,
                album: row.album,
                playedAt: row.playedAt.toISOString(),
              }))
            : [],
        publicPlaylists:
          isSelf || privacy.showPublicPlaylists
            ? shares
                .filter(
                  (share) =>
                    share.kind === 'playlist' &&
                    share.visibility === 'public' &&
                    !share.revoked,
                )
                .map((share) => publicShare(share, account.name))
            : [],
      };
    }),

  followAccount: protectedProcedure
    .input(z.object({ userId: z.string().min(1).max(200), follow: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      if (input.userId === me) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'You cannot follow yourself' });
      }
      if (input.follow) {
        if (await blockedPair(db, me, input.userId)) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Blocked account' });
        }
        await db
          .insert(musicFollows)
          .values({ followerId: me, followeeId: input.userId })
          .onConflictDoNothing();
      } else {
        await db
          .delete(musicFollows)
          .where(
            and(eq(musicFollows.followerId, me), eq(musicFollows.followeeId, input.userId)),
          );
      }
      return { following: input.follow };
    }),

  blockAccount: protectedProcedure
    .input(z.object({ userId: z.string().min(1).max(200), block: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      if (input.userId === me) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'You cannot block yourself' });
      }
      if (input.block) {
        await db
          .insert(musicBlocks)
          .values({ userId: me, blockedUserId: input.userId })
          .onConflictDoNothing();
        // Blocking severs follows in both directions.
        await db
          .delete(musicFollows)
          .where(
            or(
              and(eq(musicFollows.followerId, me), eq(musicFollows.followeeId, input.userId)),
              and(eq(musicFollows.followerId, input.userId), eq(musicFollows.followeeId, me)),
            ),
          );
      } else {
        await db
          .delete(musicBlocks)
          .where(and(eq(musicBlocks.userId, me), eq(musicBlocks.blockedUserId, input.userId)));
      }
      return { blocked: input.block };
    }),

  createShare: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['track', 'album', 'playlist']),
        trackId: z.number().int().positive().optional(),
        playlistId: z.number().int().positive().optional(),
        albumArtist: z.string().max(500).optional(),
        album: z.string().max(500).optional(),
        startSec: z.number().int().min(0).max(86400).default(0),
        visibility: z.enum(['link', 'public']).default('link'),
        expiresInDays: z.number().int().min(1).max(365).nullable().default(null),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      let title = '';
      let artist = '';
      let album = '';
      let tracks: SharedTrackSnapshot[] = [];
      if (input.kind === 'track') {
        if (!input.trackId) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'trackId required' });
        }
        const [row] = await db
          .select()
          .from(musicTracks)
          .where(and(eq(musicTracks.id, input.trackId), eq(musicTracks.userId, me)))
          .limit(1);
        if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
        title = row.title;
        artist = row.artist;
        album = row.album;
        tracks = [snapshotTrack(row)];
      } else if (input.kind === 'album') {
        const wantedAlbum = (input.album ?? '').trim();
        if (!wantedAlbum) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'album required' });
        }
        const rows = await db
          .select()
          .from(musicTracks)
          .where(and(eq(musicTracks.userId, me), eq(musicTracks.album, wantedAlbum)))
          .limit(200);
        const wantedArtist = (input.albumArtist ?? '').trim().toLowerCase();
        const filtered = wantedArtist
          ? rows.filter(
              (row) =>
                row.artist.toLowerCase() === wantedArtist ||
                row.albumArtist.toLowerCase() === wantedArtist,
            )
          : rows;
        if (filtered.length === 0) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Album not in your library' });
        }
        filtered.sort(
          (a, b) =>
            (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 999) - (b.trackNo ?? 999),
        );
        title = wantedAlbum;
        artist = filtered[0].albumArtist || filtered[0].artist;
        album = wantedAlbum;
        tracks = filtered.map(snapshotTrack);
      } else {
        if (!input.playlistId) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'playlistId required' });
        }
        const [playlist] = await db
          .select()
          .from(musicPlaylists)
          .where(and(eq(musicPlaylists.id, input.playlistId), eq(musicPlaylists.userId, me)))
          .limit(1);
        if (!playlist) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
        }
        const own = await db
          .select()
          .from(musicTracks)
          .where(eq(musicTracks.userId, me))
          .limit(5000);
        let ids: number[];
        if (playlist.kind === 'smart') {
          const rules = parseSmartPlaylistRules(playlist.rules);
          ids = rules ? evaluateSmartPlaylist(own, rules).map((track) => track.id) : [];
        } else {
          ids = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
        }
        const byId = new Map(own.map((row) => [row.id, row]));
        tracks = ids
          .map((id) => byId.get(id))
          .filter((row): row is TrackRow => row !== undefined)
          .slice(0, 200)
          .map(snapshotTrack);
        title = playlist.name;
        artist = ctx.session.user.name;
      }
      const token = randomBytes(18).toString('base64url');
      const [row] = await db
        .insert(musicShares)
        .values({
          userId: me,
          token,
          kind: input.kind,
          title,
          artist,
          album,
          artworkUrl: tracks.find((track) => track.artworkUrl)?.artworkUrl ?? null,
          startSec: clampStartSec(input.startSec),
          tracks,
          visibility: input.visibility,
          expiresAt: input.expiresInDays
            ? new Date(Date.now() + input.expiresInDays * 86_400_000)
            : null,
        })
        .returning();
      return publicShare(row, ctx.session.user.name);
    }),

  myShares: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(musicShares)
      .where(eq(musicShares.userId, ctx.session.user.id))
      .orderBy(desc(musicShares.createdAt))
      .limit(200);
    const likes = rows.length
      ? await db
          .select()
          .from(musicShareLikes)
          .where(
            inArray(
              musicShareLikes.shareId,
              rows.map((row) => row.id),
            ),
          )
      : [];
    const likeCounts = new Map<number, number>();
    for (const like of likes) likeCounts.set(like.shareId, (likeCounts.get(like.shareId) ?? 0) + 1);
    return rows.map((row) => ({
      ...publicShare(row, ctx.session.user.name),
      likes: likeCounts.get(row.id) ?? 0,
    }));
  }),

  revokeShare: protectedProcedure
    .input(z.object({ token: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadShare(db, input.token);
      if (row.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner can revoke' });
      }
      await db.update(musicShares).set({ revoked: true }).where(eq(musicShares.id, row.id));
      return { revoked: true };
    }),

  resolveShare: protectedProcedure
    .input(z.object({ token: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const me = ctx.session.user.id;
      const row = await loadShare(db, input.token);
      await assertShareAccess(db, row, me);
      const [likes, comments] = await Promise.all([
        db.select().from(musicShareLikes).where(eq(musicShareLikes.shareId, row.id)),
        db
          .select()
          .from(musicShareComments)
          .where(and(eq(musicShareComments.shareId, row.id), eq(musicShareComments.hidden, false)))
          .orderBy(musicShareComments.createdAt)
          .limit(200),
      ]);
      const names = await userNames(db, [row.userId, ...comments.map((c) => c.userId)]);
      return {
        ...publicShare(row, names.get(row.userId) ?? ''),
        tracks: shareTracks(row),
        likes: likes.length,
        likedByMe: likes.some((like) => like.userId === me),
        isOwner: row.userId === me,
        comments: comments.map((comment) => ({
          id: comment.id,
          body: comment.body,
          authorId: comment.userId,
          authorName: names.get(comment.userId) ?? '',
          createdAt: comment.createdAt.toISOString(),
          mine: comment.userId === me,
        })),
      };
    }),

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
      return { id: comment.id, body: comment.body };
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
      const own = await db
        .select()
        .from(musicTracks)
        .where(eq(musicTracks.userId, me))
        .limit(5000);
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
        byKey.set(keyOf(snapshot.title, snapshot.artist), inserted.id);
        ids.push(inserted.id);
        added++;
      }
      let playlistId: number | null = null;
      if (row.kind !== 'track' && ids.length > 0) {
        const [playlist] = await db
          .insert(musicPlaylists)
          .values({ userId: me, name: row.title, trackIds: ids })
          .returning();
        playlistId = playlist.id;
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
        } catch {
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

  activityFeed: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const me = ctx.session.user.id;
    const following = await db
      .select()
      .from(musicFollows)
      .where(eq(musicFollows.followerId, me));
    const followedIds = following.map((row) => row.followeeId);
    if (followedIds.length === 0) return { entries: [], followingCount: 0 };
    const [shares, history, profiles, blocks] = await Promise.all([
      db
        .select()
        .from(musicShares)
        .where(inArray(musicShares.userId, followedIds))
        .orderBy(desc(musicShares.createdAt))
        .limit(100),
      db
        .select()
        .from(musicHistory)
        .where(inArray(musicHistory.userId, followedIds))
        .orderBy(desc(musicHistory.playedAt))
        .limit(200),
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
      limit: 50,
    });
    return { entries, followingCount: followedIds.length };
  }),
};
