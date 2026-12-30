import { randomBytes } from 'node:crypto';
import {
  evaluateSmartPlaylist,
  parseSmartPlaylistRules,
} from '@dockflow/plugin-music/functions/music-smart-playlist';
import {
  clampStartSec,
  type SharedTrackSnapshot,
} from '@dockflow/plugin-music/functions/music-social';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import {
  musicPlaylists,
  musicShareComments,
  musicShareLikes,
  musicShares,
  musicTracks,
} from '@dockflow/client/db/schema';
import { clampStartSec } from '@dockflow/client/lib/clamp-start-sec';
import { evaluateSmartPlaylist } from '@dockflow/client/lib/evaluate-smart-playlist';
import type { SharedTrackSnapshot } from '@dockflow/client/lib/music-social';
import { parseSmartPlaylistRules } from '@dockflow/client/lib/parse-smart-playlist-rules';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { assertShareAccess } from './assert-share-access';
import { loadShare } from './load-share';
import { publicShare } from './public-share';
import { shareTracks } from './share-tracks';
import { snapshotTrack } from './snapshot-track';
import type { TrackRow } from './social-types';
import { userNames } from './user-names';

export const musicSocialShareProcedures = {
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
          (a, b) => (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 999) - (b.trackNo ?? 999),
        );
        title = wantedAlbum;
        artist = filtered[0]!.albumArtist || filtered[0]!.artist;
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
      return publicShare(row!, ctx.session.user.name);
    }),

  myShares: protectedProcedure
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
      const rows = await db
        .select()
        .from(musicShares)
        .where(eq(musicShares.userId, ctx.session.user.id))
        .orderBy(desc(musicShares.createdAt), desc(musicShares.id));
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
      for (const like of likes)
        likeCounts.set(like.shareId, (likeCounts.get(like.shareId) ?? 0) + 1);
      const shares = rows.map((row) => ({
        ...publicShare(row, ctx.session.user.name),
        likes: likeCounts.get(row.id) ?? 0,
        createdAt: row.createdAt,
        shareId: row.id,
      }));
      const page = sortedKeysetPage(shares, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'desc',
        keyOf: (share) => ({
          key: share.createdAt.toISOString(),
          id: String(share.shareId).padStart(20, '0'),
        }),
      });
      return {
        items: page.items.map(({ createdAt: _createdAt, shareId: _shareId, ...share }) => share),
        nextCursor: page.nextCursor,
      };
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
          // id is the insertion sequence: comments written in one
          // transaction share a createdAt, so it breaks the tie in
          // commit order (database.md §13).
          .orderBy(asc(musicShareComments.createdAt), asc(musicShareComments.id))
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
};
