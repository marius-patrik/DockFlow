import {
  musicHistory,
  musicPodcastBookmarks,
  musicPodcastEpisodes,
  musicPodcasts,
} from './db/schema';
import { buildOpml } from '@dockflow/client/lib/build-opml';
import { episodeProgressState } from '@dockflow/client/lib/episode-progress-state';
import type { PodcastFeed } from '@dockflow/client/lib/music-podcast';
import { parsePodcastFeed } from '@dockflow/client/lib/music-podcast-parse-podcast-feed';
import { normalizeFeedUrl } from '@dockflow/client/lib/normalize-feed-url';
import { parseOpml } from '@dockflow/client/lib/parse-opml';
import { parsePodcastDirectoryResult } from '@dockflow/client/lib/parse-podcast-directory-result';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { assertUpstreamUrlAllowed } from './assert-upstream-url-allowed';
import { fetchUpstream, fetchUpstreamStream } from './fetch-upstream';
import { getAuth } from './get-auth';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';
import { requireTupleCursor } from './require-keyset-cursor';
import { sortedKeysetPage } from './sorted-keyset-page';

/**
 * Music slice 9: podcasts (.agents/plans/music-app.md). Subscribe by RSS/Atom
 * feed URL or Apple directory search, episode sync on refresh, resume
 * position + played state, timestamped bookmarks, OPML import/export.
 * Episode audio streams through a same-origin proxy with Range forwarding
 * so CORS never silences the WebAudio EQ graph and seeking works.
 * Every procedure auto-projects as an MCP tool; all upstream fetches pass
 * the shared SSRF guard.
 */

const FEED_HEADERS: [string, string][] = [
  ['accept', 'application/rss+xml, application/atom+xml, application/xml, text/xml'],
  ['user-agent', 'Dockflow/0.1 (music podcasts)'],
];

async function fetchFeed(feedUrl: string): Promise<PodcastFeed> {
  const result = await fetchUpstream(feedUrl, {
    headers: FEED_HEADERS,
    maxBytes: 8 * 1024 * 1024,
    timeoutMs: 20_000,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({ code: 'BAD_GATEWAY', message: `Feed fetch returned ${result.status}` });
  }
  const feed = parsePodcastFeed(new TextDecoder().decode(result.body));
  if (!feed) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'That URL is not a podcast feed with playable episodes',
    });
  }
  return feed;
}

/** Insert feed episodes that are new by guid; returns how many were added. */
async function syncEpisodes(userId: string, podcastId: number, feed: PodcastFeed): Promise<number> {
  const db = requireDb();
  const existing = await db
    .select({ guid: musicPodcastEpisodes.guid })
    .from(musicPodcastEpisodes)
    .where(eq(musicPodcastEpisodes.podcastId, podcastId));
  const known = new Set(existing.map((row) => row.guid));
  const fresh = feed.episodes.filter((episode) => !known.has(episode.guid));
  if (fresh.length) {
    await db.insert(musicPodcastEpisodes).values(
      fresh.map((episode) => ({
        podcastId,
        userId,
        guid: episode.guid,
        title: episode.title,
        description: episode.description,
        audioUrl: episode.audioUrl,
        audioType: episode.audioType,
        durationSec: episode.durationSec,
        publishedAt: episode.publishedAt ? new Date(episode.publishedAt) : null,
        episodeNo: episode.episodeNo,
        seasonNo: episode.seasonNo,
        chaptersUrl: episode.chaptersUrl,
        transcriptUrl: episode.transcriptUrl,
      })),
    );
  }
  return fresh.length;
}

async function subscribe(userId: string, rawFeedUrl: string) {
  const feedUrl = normalizeFeedUrl(rawFeedUrl);
  if (!feedUrl) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Feed URL must be http(s) without credentials',
    });
  }
  const db = requireDb();
  const [existing] = await db
    .select()
    .from(musicPodcasts)
    .where(and(eq(musicPodcasts.userId, userId), eq(musicPodcasts.feedUrl, feedUrl)))
    .limit(1);
  const feed = await fetchFeed(feedUrl);
  const meta = {
    title: feed.title,
    author: feed.author,
    description: feed.description,
    artworkUrl: feed.artworkUrl,
    language: feed.language,
    website: feed.website,
    lastFetchedAt: new Date(),
  };
  if (existing) {
    const [row] = await db
      .update(musicPodcasts)
      .set(meta)
      .where(eq(musicPodcasts.id, existing.id))
      .returning();
    const added = await syncEpisodes(userId, existing.id, feed);
    return { podcast: row ?? existing, added, existed: true };
  }
  const [row] = await db
    .insert(musicPodcasts)
    .values({ userId, feedUrl, ...meta })
    .returning();
  if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Insert failed' });
  const added = await syncEpisodes(userId, row.id, feed);
  return { podcast: row, added, existed: false };
}

async function ownedPodcast(userId: string, id: number) {
  const db = requireDb();
  const [podcast] = await db
    .select()
    .from(musicPodcasts)
    .where(and(eq(musicPodcasts.id, id), eq(musicPodcasts.userId, userId)))
    .limit(1);
  if (!podcast) throw new TRPCError({ code: 'NOT_FOUND', message: 'Podcast not found' });
  return podcast;
}

async function ownedEpisode(userId: string, id: number) {
  const db = requireDb();
  const [episode] = await db
    .select()
    .from(musicPodcastEpisodes)
    .where(and(eq(musicPodcastEpisodes.id, id), eq(musicPodcastEpisodes.userId, userId)))
    .limit(1);
  if (!episode) throw new TRPCError({ code: 'NOT_FOUND', message: 'Episode not found' });
  return episode;
}

export const musicPodcastProcedures = {
  podcastSubscriptions: protectedProcedure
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
      const podcasts = await db
        .select()
        .from(musicPodcasts)
        .where(eq(musicPodcasts.userId, ctx.session.user.id))
        .orderBy(asc(musicPodcasts.title), asc(musicPodcasts.id));
      if (!podcasts.length) return { items: [], nextCursor: null };
      const episodes = await db
        .select({
          podcastId: musicPodcastEpisodes.podcastId,
          positionSec: musicPodcastEpisodes.positionSec,
          durationSec: musicPodcastEpisodes.durationSec,
          played: musicPodcastEpisodes.played,
          publishedAt: musicPodcastEpisodes.publishedAt,
        })
        .from(musicPodcastEpisodes)
        .where(
          inArray(
            musicPodcastEpisodes.podcastId,
            podcasts.map((podcast) => podcast.id),
          ),
        );
      const subscriptions = podcasts.map((podcast) => {
        const own = episodes.filter((episode) => episode.podcastId === podcast.id);
        const unplayed = own.filter(
          (episode) =>
            episodeProgressState(episode.positionSec, episode.durationSec, episode.played) !==
            'played',
        ).length;
        const latest = own.reduce<Date | null>(
          (max, episode) =>
            episode.publishedAt && (!max || episode.publishedAt > max) ? episode.publishedAt : max,
          null,
        );
        return { ...podcast, episodeCount: own.length, unplayedCount: unplayed, latestAt: latest };
      });
      return sortedKeysetPage(subscriptions, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'asc',
        keyOf: (podcast) => ({ key: podcast.title, id: String(podcast.id).padStart(20, '0') }),
      });
    }),
  /** Apple podcast directory search (no key; metadata + feed URL only). */
  podcastSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().min(1).max(200),
        limit: z.number().int().min(1).max(50).default(25),
      }),
    )
    .query(async ({ input }) => {
      const params = new URLSearchParams({
        term: input.query,
        media: 'podcast',
        entity: 'podcast',
        limit: String(input.limit),
      });
      const result = await fetchUpstream(`https://itunes.apple.com/search?${params.toString()}`, {
        headers: [['user-agent', 'Dockflow/0.1 (music podcasts)']],
        maxBytes: 4 * 1024 * 1024,
        timeoutMs: 15_000,
      });
      if (result.status < 200 || result.status >= 300) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `Podcast directory returned ${result.status}`,
        });
      }
      const parsed = JSON.parse(new TextDecoder().decode(result.body)) as {
        results?: unknown[];
      };
      return (parsed.results ?? [])
        .map(parsePodcastDirectoryResult)
        .filter((row): row is NonNullable<typeof row> => Boolean(row));
    }),
  podcastSubscribe: protectedProcedure
    .input(z.object({ feedUrl: z.string().min(4).max(2000) }))
    .mutation(({ ctx, input }) => subscribe(ctx.session.user.id, input.feedUrl)),
  podcastRefresh: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const podcast = await ownedPodcast(ctx.session.user.id, input.id);
      return subscribe(ctx.session.user.id, podcast.feedUrl);
    }),
  podcastRefreshAll: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    const podcasts = await db
      .select()
      .from(musicPodcasts)
      .where(eq(musicPodcasts.userId, ctx.session.user.id))
      .limit(200);
    let added = 0;
    let failed = 0;
    for (const podcast of podcasts) {
      try {
        added += (await subscribe(ctx.session.user.id, podcast.feedUrl)).added;
      } catch (error) {
        ignoreCaughtError(
          'podcast refresh all in music podcast',
          error,
          'optional status query; the fallback reports unknown',
        );
        failed += 1;
      }
    }
    return { refreshed: podcasts.length - failed, failed, added };
  }),
  podcastUnsubscribe: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const podcast = await ownedPodcast(ctx.session.user.id, input.id);
      const db = requireDb();
      await db.delete(musicPodcasts).where(eq(musicPodcasts.id, podcast.id));
      return { removed: podcast.id };
    }),
  podcastEpisodes: protectedProcedure
    .input(
      z.object({
        podcastId: z.number().int(),
        filter: z.enum(['all', 'unplayed', 'in-progress']).default('all'),
        cursor: z.string().min(1).max(512).optional(),
        limit: z.number().int().min(1).max(500).default(200),
      }),
    )
    .query(async ({ ctx, input }) => {
      await ownedPodcast(ctx.session.user.id, input.podcastId);
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicPodcastEpisodes)
        .where(eq(musicPodcastEpisodes.podcastId, input.podcastId))
        .orderBy(desc(musicPodcastEpisodes.publishedAt), desc(musicPodcastEpisodes.id));
      const filtered = rows
        .map((episode) => ({
          ...episode,
          state: episodeProgressState(episode.positionSec, episode.durationSec, episode.played),
        }))
        .filter((episode) => input.filter === 'all' || episode.state === input.filter);
      return sortedKeysetPage(filtered, {
        cursor: requireTupleCursor(input.cursor),
        limit: input.limit,
        direction: 'desc',
        keyOf: (episode) => ({
          key: episode.publishedAt?.toISOString() ?? '',
          id: String(episode.id).padStart(20, '0'),
        }),
      });
    }),
  podcastUpdateProgress: protectedProcedure
    .input(
      z.object({
        episodeId: z.number().int(),
        positionSec: z
          .number()
          .min(0)
          .max(60 * 60 * 24),
        durationSec: z
          .number()
          .min(0)
          .max(60 * 60 * 24)
          .optional(),
        recordHistory: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const episode = await ownedEpisode(ctx.session.user.id, input.episodeId);
      const durationSec =
        input.durationSec && input.durationSec > 0
          ? Math.round(input.durationSec)
          : episode.durationSec;
      const positionSec = Math.round(input.positionSec);
      const played = episodeProgressState(positionSec, durationSec, episode.played) === 'played';
      const db = requireDb();
      const [row] = await db
        .update(musicPodcastEpisodes)
        .set({ positionSec, durationSec, played })
        .where(eq(musicPodcastEpisodes.id, episode.id))
        .returning();
      if (input.recordHistory) {
        const podcast = await ownedPodcast(ctx.session.user.id, episode.podcastId);
        await db.insert(musicHistory).values({
          userId: ctx.session.user.id,
          trackId: null,
          title: episode.title,
          artist: podcast.title,
          album: 'Podcast',
          artworkUrl: podcast.artworkUrl || null,
          contextLabel: 'podcast',
        });
      }
      return row;
    }),
  podcastMarkPlayed: protectedProcedure
    .input(z.object({ episodeId: z.number().int(), played: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const episode = await ownedEpisode(ctx.session.user.id, input.episodeId);
      const db = requireDb();
      const [row] = await db
        .update(musicPodcastEpisodes)
        .set({
          played: input.played,
          positionSec: input.played ? (episode.durationSec ?? episode.positionSec) : 0,
        })
        .where(eq(musicPodcastEpisodes.id, episode.id))
        .returning();
      return row;
    }),
  podcastBookmarks: protectedProcedure
    .input(
      z
        .object({
          episodeId: z.number().int().optional(),
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .default({}),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select({
          bookmark: musicPodcastBookmarks,
          episodeTitle: musicPodcastEpisodes.title,
          podcastId: musicPodcastEpisodes.podcastId,
        })
        .from(musicPodcastBookmarks)
        .innerJoin(
          musicPodcastEpisodes,
          eq(musicPodcastBookmarks.episodeId, musicPodcastEpisodes.id),
        )
        .where(
          input.episodeId
            ? and(
                eq(musicPodcastBookmarks.userId, ctx.session.user.id),
                eq(musicPodcastBookmarks.episodeId, input.episodeId),
              )
            : eq(musicPodcastBookmarks.userId, ctx.session.user.id),
        )
        .orderBy(desc(musicPodcastBookmarks.createdAt), desc(musicPodcastBookmarks.id));
      const bookmarks = rows.map((row) => ({
        ...row.bookmark,
        episodeTitle: row.episodeTitle,
        podcastId: row.podcastId,
      }));
      return sortedKeysetPage(bookmarks, {
        cursor: requireTupleCursor(input.cursor),
        limit: input.limit ?? 50,
        direction: 'desc',
        keyOf: (bookmark) => ({
          key: bookmark.createdAt.toISOString(),
          id: String(bookmark.id).padStart(20, '0'),
        }),
      });
    }),
  podcastAddBookmark: protectedProcedure
    .input(
      z.object({
        episodeId: z.number().int(),
        positionSec: z
          .number()
          .min(0)
          .max(60 * 60 * 24),
        note: z.string().max(500).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await ownedEpisode(ctx.session.user.id, input.episodeId);
      const db = requireDb();
      const [row] = await db
        .insert(musicPodcastBookmarks)
        .values({
          userId: ctx.session.user.id,
          episodeId: input.episodeId,
          positionSec: Math.round(input.positionSec),
          note: input.note.trim(),
        })
        .returning();
      return row;
    }),
  podcastDeleteBookmark: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [bookmark] = await db
        .select()
        .from(musicPodcastBookmarks)
        .where(
          and(
            eq(musicPodcastBookmarks.id, input.id),
            eq(musicPodcastBookmarks.userId, ctx.session.user.id),
          ),
        )
        .limit(1);
      if (!bookmark) throw new TRPCError({ code: 'NOT_FOUND', message: 'Bookmark not found' });
      await db.delete(musicPodcastBookmarks).where(eq(musicPodcastBookmarks.id, bookmark.id));
      return { removed: bookmark.id };
    }),
  podcastExportOpml: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    const podcasts = await db
      .select()
      .from(musicPodcasts)
      .where(eq(musicPodcasts.userId, ctx.session.user.id))
      .orderBy(asc(musicPodcasts.title));
    return {
      filename: 'dockflow-podcasts.opml',
      content: buildOpml(
        podcasts.map((podcast) => ({ title: podcast.title, feedUrl: podcast.feedUrl })),
      ),
    };
  }),
  podcastImportOpml: protectedProcedure
    .input(
      z.object({
        content: z
          .string()
          .min(1)
          .max(2 * 1024 * 1024),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const subscriptions = parseOpml(input.content).slice(0, 100);
      if (!subscriptions.length) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No podcast feeds in that OPML' });
      }
      let imported = 0;
      let failed = 0;
      for (const subscription of subscriptions) {
        try {
          await subscribe(ctx.session.user.id, subscription.feedUrl);
          imported += 1;
        } catch (error) {
          ignoreCaughtError(
            'podcast import opml in music podcast',
            error,
            'malformed or absent input is an expected validation outcome',
          );
          failed += 1;
        }
      }
      return { imported, failed, total: subscriptions.length };
    }),
};

/**
 * Same-origin episode proxy: GET /api/music/podcast-episode/:id
 * Session + ownership checked; Range forwarded for seeking; every
 * redirect hop passes the SSRF guard.
 */
export async function handleMusicPodcastEpisode(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/music\/podcast-episode\/(\d+)$/);
  if (!match) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const db = requireDb();
  const [episode] = await db
    .select()
    .from(musicPodcastEpisodes)
    .where(
      and(
        eq(musicPodcastEpisodes.id, Number(match[1])),
        eq(musicPodcastEpisodes.userId, session.user.id),
      ),
    )
    .limit(1);
  if (!episode) return Response.json({ error: 'episode not found' }, { status: 404 });

  const headers: [string, string][] = [['user-agent', 'Dockflow/0.1 (music podcasts)']];
  const range = request.headers.get('range');
  if (range) headers.push(['range', range]);
  const response = await fetchUpstreamStream(episode.audioUrl, {
    headers,
    maxRedirects: 5,
    signal: request.signal,
  }).catch((error: unknown) => {
    ignoreCaughtError(
      'handle music podcast episode in music podcast',
      error,
      'upstream unreachable; the 502 below is the outcome',
    );
    return null;
  });
  if (!response || response.status < 200 || response.status >= 300 || !response.body) {
    return Response.json(
      { error: response ? `upstream ${response.status}` : 'upstream unreachable' },
      { status: 502 },
    );
  }
  const upstreamHeader = (name: string) => response.headers.find(([key]) => key === name)?.[1];
  const out = new Headers({
    'content-type': upstreamHeader('content-type') ?? episode.audioType ?? 'audio/mpeg',
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    'accept-ranges': upstreamHeader('accept-ranges') ?? 'bytes',
  });
  for (const name of ['content-length', 'content-range']) {
    const value = upstreamHeader(name);
    if (value) out.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers: out });
}
