/**
 * Music slice 26: privacy, safety & legal server procedures
 * (.agents/notes/plans/music-privacy.md). Protections catalogue, full
 * per-account data export, delete-my-music-data (rows + unshared
 * server audio objects), upload dry-run, and the shared
 * per-provider rate limiter + response cache remote catalogue
 * calls go through. Every procedure auto-projects as an MCP tool;
 * deletion is confirmation-gated in classify-tool.ts.
 */
import { rm } from 'node:fs/promises';
import path from 'node:path';
import {
  musicAcquisitions,
  musicBlocks,
  musicFollows,
  musicHistory,
  musicPlaylists,
  musicPodcastBookmarks,
  musicPodcastEpisodes,
  musicPodcasts,
  musicQueue,
  musicReports,
  musicShareComments,
  musicShareLikes,
  musicShares,
  musicSocialProfiles,
  musicStations,
  musicTracks,
} from '@dockflow/client/db/schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  buildMusicDataExport,
  MUSIC_RATE_LIMITS,
  MUSIC_UPLOAD_FORMATS,
  MUSIC_UPLOAD_MAX_BYTES,
  REMOTE_SOURCE_LICENCES,
  TokenBucket,
  validateMusicUpload,
} from '@dockflow/plugin-music/functions/music-privacy';
import { TRPCError } from '@trpc/server';
import { eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { fetchUpstream } from './fetch-upstream';
import { OBJECTS_DIR } from './music/music-store-constants';
import { protectedProcedure, requireDb } from './procedure';

/* ---- remote-source rate limiting + caching (shared) ---- */

const buckets = new Map<string, TokenBucket>();
const responseCache = new Map<string, { at: number; ttlMs: number; value: unknown }>();
const RESPONSE_CACHE_MAX = 256;

function bucketFor(provider: string): TokenBucket {
  let bucket = buckets.get(provider);
  if (!bucket) {
    bucket = new TokenBucket(
      MUSIC_RATE_LIMITS[provider] ?? { perMinute: 60, burst: 10, cacheTtlMs: 300_000 },
      Date.now(),
    );
    buckets.set(provider, bucket);
  }
  return bucket;
}

export function musicRateLimitState(): {
  provider: string;
  perMinute: number;
  burst: number;
  tokens: number;
  blockedForMs: number;
}[] {
  const now = Date.now();
  return Object.entries(MUSIC_RATE_LIMITS)
    .filter(([provider]) => provider !== 'default')
    .map(([provider, budget]) => ({
      provider,
      perMinute: budget.perMinute,
      burst: budget.burst,
      ...bucketFor(provider).state(now),
    }));
}

/**
 * Rate-limited, TTL-cached JSON fetch for remote music sources.
 * Exhausted budget or a provider 429 (Retry-After honoured) serves
 * the cached copy when present, otherwise null — never a retry storm.
 */
export async function musicRemoteFetchJson<T>(
  provider: string,
  url: string,
  extraHeaders: [string, string][] = [],
): Promise<T | null> {
  const budget = MUSIC_RATE_LIMITS[provider] ?? { perMinute: 60, burst: 10, cacheTtlMs: 300_000 };
  const cacheKey = `${provider}:${url}`;
  const cached = responseCache.get(cacheKey);
  if (cached && Date.now() - cached.at < cached.ttlMs) return cached.value as T;
  const bucket = bucketFor(provider);
  if (bucket.tryConsume(Date.now()) > 0) {
    return cached ? (cached.value as T) : null;
  }
  try {
    const result = await fetchUpstream(url, {
      headers: [
        ['accept', 'application/json'],
        ['user-agent', 'Dockflow/0.1 (music catalogue)'],
        ...extraHeaders,
      ],
      maxBytes: 4 * 1024 * 1024,
      timeoutMs: 15_000,
    });
    if (result.status === 429) {
      const retryAfter = result.headers.find(([name]) => name.toLowerCase() === 'retry-after')?.[1];
      const seconds = Number(retryAfter);
      bucket.backOff(Date.now(), Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 60_000);
      return cached ? (cached.value as T) : null;
    }
    if (result.status < 200 || result.status >= 300) return null;
    const value = JSON.parse(Buffer.from(result.body).toString('utf8')) as T;
    if (responseCache.size >= RESPONSE_CACHE_MAX) {
      const oldest = responseCache.keys().next().value;
      if (oldest) responseCache.delete(oldest);
    }
    responseCache.set(cacheKey, { at: Date.now(), ttlMs: budget.cacheTtlMs, value });
    return value;
  } catch {
    return cached ? (cached.value as T) : null;
  }
}

/* ---- procedures ---- */

export const musicPrivacyProcedures = {
  privacyCatalogue: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    const [tracks, playlists, history] = await Promise.all([
      db.select({ id: musicTracks.id }).from(musicTracks).where(eq(musicTracks.userId, userId)),
      db
        .select({ id: musicPlaylists.id })
        .from(musicPlaylists)
        .where(eq(musicPlaylists.userId, userId)),
      db.select({ id: musicHistory.id }).from(musicHistory).where(eq(musicHistory.userId, userId)),
    ]);
    return {
      protections: [
        'No DRM circumvention; no bundled piracy index or search',
        'Acquisition is user-initiated per item behind a rights attestation; rights are the user’s responsibility',
        'Client-device folder handles and absolute paths never leave the device; the server stores a relative manifest only',
        'Library, history and playlists are isolated per account; every query is account-scoped',
        'Library roots and downloads are path-traversal guarded; .env and internal dirs are refused',
        'Uploads pass extension, size and magic-byte validation and are only decoded, never executed',
        'Private session stops history recording; history can be exported and deleted',
        'Remote source APIs are rate-limited per provider with response caching; 429 Retry-After is honoured',
        'Explicit/clean labelling comes from provider metadata first, title markers second',
      ],
      licences: REMOTE_SOURCE_LICENCES,
      rateLimits: musicRateLimitState(),
      upload: {
        maxBytes: MUSIC_UPLOAD_MAX_BYTES,
        extensions: Object.keys(MUSIC_UPLOAD_FORMATS).sort(),
      },
      account: {
        tracks: tracks.length,
        playlists: playlists.length,
        historyEntries: history.length,
      },
    };
  }),
  exportMyData: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    const [
      tracks,
      playlists,
      queue,
      history,
      stations,
      podcasts,
      podcastEpisodes,
      podcastBookmarks,
      acquisitions,
      socialProfile,
      shares,
    ] = await Promise.all([
      db.select().from(musicTracks).where(eq(musicTracks.userId, userId)),
      db.select().from(musicPlaylists).where(eq(musicPlaylists.userId, userId)),
      db.select().from(musicQueue).where(eq(musicQueue.userId, userId)),
      db.select().from(musicHistory).where(eq(musicHistory.userId, userId)),
      db.select().from(musicStations).where(eq(musicStations.userId, userId)),
      db.select().from(musicPodcasts).where(eq(musicPodcasts.userId, userId)),
      db.select().from(musicPodcastEpisodes).where(eq(musicPodcastEpisodes.userId, userId)),
      db.select().from(musicPodcastBookmarks).where(eq(musicPodcastBookmarks.userId, userId)),
      db.select().from(musicAcquisitions).where(eq(musicAcquisitions.userId, userId)),
      db.select().from(musicSocialProfiles).where(eq(musicSocialProfiles.userId, userId)),
      db.select().from(musicShares).where(eq(musicShares.userId, userId)),
    ]);
    return buildMusicDataExport({
      exportedAt: new Date().toISOString(),
      tracks: tracks as unknown as Record<string, unknown>[],
      playlists,
      queue: queue[0] ?? null,
      history,
      stations,
      podcasts,
      podcastEpisodes,
      podcastBookmarks,
      acquisitions,
      socialProfile: socialProfile[0] ?? null,
      shares,
    });
  }),
  deleteMyMusicData: protectedProcedure
    .input(z.object({ confirm: z.literal('DELETE') }))
    .mutation(async ({ ctx }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      const ownTracks = await db
        .select({ location: musicTracks.location, residency: musicTracks.residency })
        .from(musicTracks)
        .where(eq(musicTracks.userId, userId));
      const serverLocations = [
        ...new Set(
          ownTracks
            .filter((track) => track.residency === 'server' && track.location)
            .map((track) => track.location as string),
        ),
      ];
      // Objects are content-addressed and may be shared: only unlink
      // files no other account references, only inside the store.
      let filesRemoved = 0;
      if (serverLocations.length) {
        const shared = await db
          .select({ location: musicTracks.location })
          .from(musicTracks)
          .where(ne(musicTracks.userId, userId));
        const sharedSet = new Set(shared.map((row) => row.location));
        for (const location of serverLocations) {
          if (sharedSet.has(location)) continue;
          const resolved = path.resolve(location);
          if (!resolved.startsWith(path.resolve(OBJECTS_DIR) + path.sep)) continue;
          await rm(resolved, { force: true }).catch((error: unknown) => {
            ignoreCaughtError(
              'delete my music data in music privacy',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
          filesRemoved += 1;
        }
      }
      const ownShares = await db
        .select({ id: musicShares.id })
        .from(musicShares)
        .where(eq(musicShares.userId, userId));
      const shareIds = ownShares.map((share) => share.id);
      if (shareIds.length) {
        await db.delete(musicShareComments).where(inArray(musicShareComments.shareId, shareIds));
        await db.delete(musicShareLikes).where(inArray(musicShareLikes.shareId, shareIds));
      }
      await db.delete(musicShareComments).where(eq(musicShareComments.userId, userId));
      await db.delete(musicShareLikes).where(eq(musicShareLikes.userId, userId));
      await db.delete(musicShares).where(eq(musicShares.userId, userId));
      await db.delete(musicFollows).where(eq(musicFollows.followerId, userId));
      await db.delete(musicFollows).where(eq(musicFollows.followeeId, userId));
      await db.delete(musicBlocks).where(eq(musicBlocks.userId, userId));
      await db.delete(musicBlocks).where(eq(musicBlocks.blockedUserId, userId));
      await db.delete(musicReports).where(eq(musicReports.reporterId, userId));
      await db.delete(musicSocialProfiles).where(eq(musicSocialProfiles.userId, userId));
      await db.delete(musicPodcastBookmarks).where(eq(musicPodcastBookmarks.userId, userId));
      await db.delete(musicPodcastEpisodes).where(eq(musicPodcastEpisodes.userId, userId));
      await db.delete(musicPodcasts).where(eq(musicPodcasts.userId, userId));
      await db.delete(musicStations).where(eq(musicStations.userId, userId));
      await db.delete(musicHistory).where(eq(musicHistory.userId, userId));
      await db.delete(musicAcquisitions).where(eq(musicAcquisitions.userId, userId));
      await db.delete(musicQueue).where(eq(musicQueue.userId, userId));
      await db.delete(musicPlaylists).where(eq(musicPlaylists.userId, userId));
      await db.delete(musicTracks).where(eq(musicTracks.userId, userId));
      return { ok: true, tracksRemoved: ownTracks.length, filesRemoved };
    }),
  validateUpload: protectedProcedure
    .input(
      z.object({
        filename: z.string().min(1).max(500),
        sizeBytes: z.number().int().min(0),
        headerBase64: z.string().max(4096).default(''),
      }),
    )
    .query(({ input }) => {
      const header = Buffer.from(input.headerBase64, 'base64');
      const verdict = validateMusicUpload({
        filename: input.filename,
        sizeBytes: input.sizeBytes,
        header,
      });
      if (!verdict.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: verdict.reason });
      return verdict;
    }),
};
