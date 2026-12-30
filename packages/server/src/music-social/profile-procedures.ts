import { parseSocialPrivacy, topArtists } from '@dockflow/plugin-music/functions/music-social';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { user } from '../db/auth-schema';
import {
  musicBlocks,
  musicFollows,
  musicHistory,
  musicShares,
  musicSocialProfiles,
} from '@dockflow/client/db/schema';
import { parseSocialPrivacy } from '@dockflow/client/lib/parse-social-privacy';
import { topArtists } from '@dockflow/client/lib/top-artists';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { blockedPair } from './blocked-pair';
import { privacyOf } from './privacy-of';
import { publicShare } from './public-share';

const privacyInput = z.object({
  profilePublic: z.boolean(),
  showTopArtists: z.boolean(),
  showRecentPlays: z.boolean(),
  showPublicPlaylists: z.boolean(),
  bio: z.string().max(280),
});

export const musicSocialProfileProcedures = {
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

  updateSocialProfile: protectedProcedure.input(privacyInput).mutation(async ({ ctx, input }) => {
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
  socialDirectory: protectedProcedure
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
      const [accounts, following, blocked, profiles] = await Promise.all([
        db.select({ id: user.id, name: user.name, image: user.image }).from(user),
        db.select().from(musicFollows).where(eq(musicFollows.followerId, me)),
        db.select().from(musicBlocks).where(eq(musicBlocks.userId, me)),
        db.select().from(musicSocialProfiles),
      ]);
      const followingIds = new Set(following.map((row) => row.followeeId));
      const blockedIds = new Set(blocked.map((row) => row.blockedUserId));
      const publicIds = new Set(
        profiles.filter((row) => row.profilePublic).map((row) => row.userId),
      );
      const directory = accounts
        .filter((account) => account.id !== me)
        .map((account) => ({
          ...account,
          following: followingIds.has(account.id),
          blocked: blockedIds.has(account.id),
          profilePublic: publicIds.has(account.id),
        }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
      return sortedKeysetPage(directory, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'asc',
        keyOf: (account) => ({ key: account.name, id: account.id }),
      });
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
          .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
          .limit(500),
        db
          .select()
          .from(musicShares)
          .where(eq(musicShares.userId, target))
          .orderBy(desc(musicShares.createdAt), desc(musicShares.id))
          .limit(100),
      ]);
      return {
        ...base,
        topArtists: isSelf || privacy.showTopArtists ? topArtists(history, 10) : [],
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
                    share.kind === 'playlist' && share.visibility === 'public' && !share.revoked,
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
          .where(and(eq(musicFollows.followerId, me), eq(musicFollows.followeeId, input.userId)));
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
};
