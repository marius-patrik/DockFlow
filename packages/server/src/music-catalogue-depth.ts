import { musicTracks } from '@dockflow/client/db/schema';
import { catalogueHitActions } from '@dockflow/client/lib/catalogue-hit-actions';
import { catalogueProviderStatus } from '@dockflow/client/lib/catalogue-provider-status';
import { groupDiscography } from '@dockflow/client/lib/group-discography';
import { parseMusicBrainzArtist } from '@dockflow/client/lib/music-catalogue-depth-parse-music-brainz-artist';
import { parseDiscography } from '@dockflow/client/lib/parse-discography';
import { parseMusicBrainzRelease } from '@dockflow/client/lib/parse-music-brainz-release';
import { parseWishlist } from '@dockflow/client/lib/parse-wishlist';
import { wishlistStatus } from '@dockflow/client/lib/wishlist-status';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicRemoteFetchJson } from './music-remote-fetch-json';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Catalogue depth procedures (slice 35,
 * .agents/notes/plans/music-catalogue-depth.md): provider status, MusicBrainz
 * artist page + discography, release/album page, wishlist matching
 * against the account library, hit-action resolution. All
 * auto-projected as MCP tools.
 */

const MB = 'https://musicbrainz.org/ws/2';

export function discogsToken(): string {
  return process.env.DISCOGS_TOKEN?.trim() ?? '';
}

async function fetchArtistPage(name: string) {
  const search = await musicRemoteFetchJson<{ artists?: unknown[] }>(
    'musicbrainz',
    `${MB}/artist/?query=${encodeURIComponent(`artist:"${name}"`)}&fmt=json&limit=5`,
  );
  const candidates = (search?.artists ?? [])
    .map(parseMusicBrainzArtist)
    .filter((artist): artist is NonNullable<typeof artist> => artist !== null);
  const best = candidates[0];
  if (!best) return { artist: null, candidates, discography: groupDiscography([]) };
  const [detail, groups] = await Promise.all([
    musicRemoteFetchJson<unknown>(
      'musicbrainz',
      `${MB}/artist/${best.id}?inc=aliases+tags&fmt=json`,
    ),
    musicRemoteFetchJson<unknown>(
      'musicbrainz',
      `${MB}/release-group/?artist=${best.id}&limit=100&fmt=json`,
    ),
  ]);
  return {
    artist: parseMusicBrainzArtist(detail) ?? best,
    candidates,
    discography: groupDiscography(parseDiscography(groups)),
  };
}

async function fetchAlbumPage(input: {
  releaseId?: string | undefined;
  artist?: string | undefined;
  album?: string | undefined;
}) {
  let releaseId = input.releaseId?.trim() ?? '';
  if (!releaseId) {
    const query = [
      input.artist ? `artist:"${input.artist}"` : '',
      input.album ? `release:"${input.album}"` : '',
    ]
      .filter(Boolean)
      .join(' AND ');
    const search = await musicRemoteFetchJson<{ releases?: { id: string }[] }>(
      'musicbrainz',
      `${MB}/release/?query=${encodeURIComponent(query)}&fmt=json&limit=5`,
    );
    releaseId = search?.releases?.[0]?.id ?? '';
  }
  if (!releaseId) return null;
  const detail = await musicRemoteFetchJson<unknown>(
    'musicbrainz',
    `${MB}/release/${releaseId}?inc=recordings+artist-credits+labels&fmt=json`,
  );
  return parseMusicBrainzRelease(detail);
}

const wishlistEntryInput = z.object({
  title: z.string().min(1).max(500),
  artist: z.string().max(500).default(''),
  album: z.string().max(500).default(''),
  isrc: z.string().max(32).nullable().default(null),
  providers: z.array(z.string().max(50)).max(10).default([]),
  externalRefs: z
    .array(
      z.object({
        provider: z.string().max(50),
        id: z.string().max(200),
        url: z.string().max(2000),
      }),
    )
    .max(10)
    .default([]),
  addedAt: z.number().int().min(0).default(0),
  note: z.string().max(500).default(''),
});

export const musicCatalogueDepthProcedures = {
  catalogueProviders: protectedProcedure.query(() =>
    catalogueProviderStatus({ discogsToken: discogsToken() }),
  ),
  catalogueArtist: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(200) }))
    .query(({ input }) => fetchArtistPage(input.name)),
  catalogueAlbum: protectedProcedure
    .input(
      z.object({
        releaseId: z.string().max(64).optional(),
        artist: z.string().max(200).optional(),
        album: z.string().max(200).optional(),
      }),
    )
    .query(async ({ input }) => {
      if (!input.releaseId && !input.album) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'releaseId or album required' });
      }
      return fetchAlbumPage(input);
    }),
  wishlistCheck: protectedProcedure
    .input(z.object({ entries: z.array(wishlistEntryInput).max(500) }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const library = await db
        .select({
          id: musicTracks.id,
          title: musicTracks.title,
          artist: musicTracks.artist,
          isrc: musicTracks.isrc,
        })
        .from(musicTracks)
        .where(eq(musicTracks.userId, ctx.session.user.id));
      return wishlistStatus(parseWishlist(input.entries), library);
    }),
  catalogueActions: protectedProcedure
    .input(
      z.object({
        title: z.string().max(500),
        artist: z.string().max(500),
        album: z.string().max(500).default(''),
        previewUrl: z.string().max(2000).nullable().default(null),
        providers: z.array(z.string().max(50)).max(10).default([]),
        owned: z.boolean().default(false),
        wishlisted: z.boolean().default(false),
      }),
    )
    .query(({ input }) => catalogueHitActions(input)),
};
