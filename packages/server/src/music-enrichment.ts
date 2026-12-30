import { musicHistory, musicTracks } from '@dockflow/client/db/schema';
import { artistLibrarySummary } from '@dockflow/client/lib/artist-library-summary';
import { commonsImageUrl } from '@dockflow/client/lib/commons-image-url';
import { discographyCompleteness } from '@dockflow/client/lib/discography-completeness';
import { explicitCounts } from '@dockflow/client/lib/explicit-counts';
import { groupReleaseVariants } from '@dockflow/client/lib/group-release-variants';
import { libraryArtists } from '@dockflow/client/lib/library-artists';
import type {
  EnrichmentPlay,
  EnrichmentTrack,
  MbArtist,
} from '@dockflow/client/lib/music-enrichment';
import { parseMusicBrainzArtist } from '@dockflow/client/lib/music-enrichment-parse-music-brainz-artist';
import { newReleasesSince } from '@dockflow/client/lib/new-releases-since';
import { parseAlbumCredits } from '@dockflow/client/lib/parse-album-credits';
import { parseCoverArtImages } from '@dockflow/client/lib/parse-cover-art-images';
import { parseReleaseGroups } from '@dockflow/client/lib/parse-release-groups';
import { parseWikidataArtist } from '@dockflow/client/lib/parse-wikidata-artist';
import { pickMusicBrainzArtist } from '@dockflow/client/lib/pick-music-brainz-artist';
import { similarArtists } from '@dockflow/client/lib/similar-artists';
import { trackPopularity } from '@dockflow/client/lib/track-popularity';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicHistory, musicTracks } from './db/schema';
import { fetchUpstream } from './fetch-upstream';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 16: artist/album enrichment (.agents/notes/plans/music-app.md).
 * Artist pages (bio + image via Wikidata/Wikipedia, discography
 * completeness and missing albums vs MusicBrainz release groups,
 * related artists from MusicBrainz relations plus the local similar
 * engine), followed-artist new-release alerts, album credits + booklet
 * images (MusicBrainz + Cover Art Archive), release-variant grouping,
 * explicit/clean badges and own-stats track popularity. All external
 * sources are free and keyless; responses are cached in-process for an
 * hour and MusicBrainz requests are serialised (its 1 req/s etiquette).
 * Pure logic in `packages/client/src/lib/music-enrichment.ts`; every procedure
 * auto-projects as an MCP tool. Unavailable upstreams answer with
 * `source: null` sections instead of failing the whole page.
 */

type TrackRow = typeof musicTracks.$inferSelect;

function toEnrichmentTrack(row: TrackRow): EnrichmentTrack {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    albumArtist: row.albumArtist,
    genre: row.genre,
    year: row.year,
    favourite: row.favourite,
    rating: row.rating,
    artworkUrl: row.artworkUrl,
  };
}

async function loadLibrary(userId: string): Promise<{
  tracks: EnrichmentTrack[];
  plays: EnrichmentPlay[];
}> {
  const db = requireDb();
  const [trackRows, historyRows] = await Promise.all([
    db.select().from(musicTracks).where(eq(musicTracks.userId, userId)).limit(5000),
    db
      .select()
      .from(musicHistory)
      .where(eq(musicHistory.userId, userId))
      .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
      .limit(5000),
  ]);
  return {
    tracks: trackRows.map(toEnrichmentTrack),
    plays: historyRows.map((row) => ({
      trackId: row.trackId,
      title: row.title,
      artist: row.artist,
      playedAtMs: row.playedAt.getTime(),
    })),
  };
}

function toDiscoveryTracks(tracks: EnrichmentTrack[]) {
  return tracks.map((track) => ({
    ...track,
    composer: '',
    format: null,
    source: '',
    residency: '',
    bpm: null,
    musicalKey: '',
    energy: null,
    danceability: null,
    valence: null,
    loudnessLufs: null,
    durationMs: null,
    createdAtMs: 0,
  }));
}

const cache = new Map<string, { at: number; value: unknown }>();
const CACHE_TTL_MS = 60 * 60 * 1000;
let musicBrainzChain: Promise<unknown> = Promise.resolve();

async function fetchJson(url: string): Promise<unknown | null> {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;
  const run = async (): Promise<unknown | null> => {
    try {
      const result = await fetchUpstream(url, {
        headers: [
          ['accept', 'application/json'],
          ['user-agent', 'Dockflow/0.1 (music enrichment; https://musicbrainz.org)'],
        ],
        maxBytes: 4 * 1024 * 1024,
        timeoutMs: 15_000,
      });
      if (result.status < 200 || result.status >= 300) return null;
      const value = JSON.parse(Buffer.from(result.body).toString('utf8')) as unknown;
      cache.set(url, { at: Date.now(), value });
      return value;
    } catch (error) {
      ignoreCaughtError(
        'run in music enrichment',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      return null;
    }
  };
  if (url.includes('musicbrainz.org')) {
    // MusicBrainz etiquette: at most one request per second per client.
    const next = musicBrainzChain.then(run, run);
    musicBrainzChain = next.then(
      () => new Promise((resolve) => setTimeout(resolve, 1000)),
      () => new Promise((resolve) => setTimeout(resolve, 1000)),
    );
    return next;
  }
  return run();
}

const MB = 'https://musicbrainz.org/ws/2';

async function resolveArtist(name: string, mbid: string | null): Promise<MbArtist | null> {
  let id = mbid;
  if (!id) {
    const search = await fetchJson(
      `${MB}/artist/?query=${encodeURIComponent(`artist:"${name}"`)}&fmt=json&limit=5`,
    );
    id = pickMusicBrainzArtist(search, name)?.mbid ?? null;
  }
  if (!id) return null;
  const detail = await fetchJson(
    `${MB}/artist/${id}?inc=genres+tags+aliases+url-rels+artist-rels&fmt=json`,
  );
  return parseMusicBrainzArtist(detail);
}

async function releaseGroupsFor(mbid: string) {
  const json = await fetchJson(
    `${MB}/release-group/?artist=${mbid}&type=album|ep|single&fmt=json&limit=100`,
  );
  return parseReleaseGroups(json);
}

async function bioAndImage(artist: MbArtist): Promise<{
  bio: string | null;
  bioSource: string | null;
  imageUrl: string | null;
  imageSource: string | null;
}> {
  let imageUrl: string | null = null;
  let wikipediaTitle: string | null = null;
  if (artist.wikidataId) {
    const entity = await fetchJson(
      `https://www.wikidata.org/wiki/Special:EntityData/${artist.wikidataId}.json`,
    );
    const parsed = parseWikidataArtist(entity, artist.wikidataId);
    if (parsed.imageFile) imageUrl = commonsImageUrl(parsed.imageFile);
    wikipediaTitle = parsed.wikipediaTitle;
  }
  if (!wikipediaTitle && artist.wikipediaUrl) {
    wikipediaTitle = decodeURIComponent(artist.wikipediaUrl.split('/wiki/')[1] ?? '') || null;
  }
  let bio: string | null = null;
  if (wikipediaTitle) {
    const summary = (await fetchJson(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikipediaTitle)}`,
    )) as { extract?: string; thumbnail?: { source?: string } } | null;
    bio = summary?.extract ?? null;
    imageUrl ??= summary?.thumbnail?.source ?? null;
  }
  return {
    bio,
    bioSource: bio ? 'Wikipedia (CC BY-SA)' : null,
    imageUrl,
    imageSource: imageUrl ? 'Wikimedia Commons / Wikipedia' : null,
  };
}

export const musicEnrichmentProcedures = {
  enrichmentOverview: protectedProcedure
    .input(z.object({ popularityLimit: z.number().int().min(1).max(100).default(25) }))
    .query(async ({ ctx, input }) => {
      const { tracks, plays } = await loadLibrary(ctx.session.user.id);
      return {
        artists: libraryArtists(tracks).slice(0, 100),
        variantGroups: groupReleaseVariants(tracks),
        popular: trackPopularity(tracks, plays, input.popularityLimit),
        explicit: explicitCounts(tracks),
        libraryTracks: tracks.length,
      };
    }),

  enrichmentArtistPage: protectedProcedure
    .input(
      z.object({
        artist: z.string().min(1).max(500),
        mbid: z.string().max(64).nullable().default(null),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { tracks, plays } = await loadLibrary(ctx.session.user.id);
      const library = artistLibrarySummary(tracks, plays, input.artist);
      const mbArtist = await resolveArtist(input.artist, input.mbid);
      if (!mbArtist) {
        return {
          library,
          artist: null,
          bio: null,
          bioSource: null,
          imageUrl: library.artworkUrl,
          imageSource: library.artworkUrl ? 'library artwork' : null,
          completeness: null,
          discography: [],
          related: [],
          similarLocal: similarArtists(toDiscoveryTracks(tracks), input.artist),
          topTracks: trackPopularity(
            tracks.filter(
              (track) => track.artist === input.artist || track.albumArtist === input.artist,
            ),
            plays,
            10,
          ),
          variants: groupReleaseVariants(tracks).filter((group) => group.artist === input.artist),
          source: null as string | null,
        };
      }
      const [groups, bioImage] = await Promise.all([
        releaseGroupsFor(mbArtist.mbid),
        bioAndImage(mbArtist),
      ]);
      const completeness = discographyCompleteness(tracks, mbArtist.name, groups);
      return {
        library,
        artist: mbArtist,
        ...bioImage,
        imageUrl: bioImage.imageUrl ?? library.artworkUrl,
        completeness: {
          total: completeness.total,
          owned: completeness.owned,
          percent: completeness.percent,
          missing: completeness.missing,
        },
        discography: groups.map((group) => ({
          ...group,
          ownedAlbum:
            completeness.ownedGroups.find((owned) => owned.mbid === group.mbid)?.libraryAlbum ??
            null,
        })),
        related: mbArtist.related,
        similarLocal: similarArtists(toDiscoveryTracks(tracks), input.artist),
        topTracks: trackPopularity(
          tracks.filter(
            (track) => track.artist === input.artist || track.albumArtist === input.artist,
          ),
          plays,
          10,
        ),
        variants: groupReleaseVariants(tracks).filter((group) => group.artist === input.artist),
        source: 'MusicBrainz (CC0) + Wikidata/Wikipedia' as string | null,
      };
    }),

  followedNewReleases: protectedProcedure
    .input(
      z.object({
        followed: z
          .array(
            z.object({
              name: z.string().min(1).max(500),
              mbid: z.string().max(64).nullable().default(null),
              since: z.string().max(32),
            }),
          )
          .max(50)
          .default([]),
      }),
    )
    .query(async ({ input }) => {
      const alerts = [];
      for (const entry of input.followed) {
        const artist = await resolveArtist(entry.name, entry.mbid);
        if (!artist) {
          alerts.push({ artist: entry.name, mbid: entry.mbid, releases: [], unavailable: true });
          continue;
        }
        const groups = await releaseGroupsFor(artist.mbid);
        alerts.push({
          artist: artist.name,
          mbid: artist.mbid,
          releases: newReleasesSince(groups, entry.since),
          unavailable: false,
        });
      }
      return { alerts, checkedAt: new Date().toISOString() };
    }),

  albumCredits: protectedProcedure
    .input(z.object({ artist: z.string().min(1).max(500), album: z.string().min(1).max(500) }))
    .query(async ({ input }) => {
      const search = (await fetchJson(
        `${MB}/release/?query=${encodeURIComponent(
          `release:"${input.album}" AND artist:"${input.artist}"`,
        )}&fmt=json&limit=5`,
      )) as { releases?: { id?: string | undefined }[] } | null;
      const releaseId = search?.releases?.[0]?.id;
      if (!releaseId) return { credits: null, images: [], source: null as string | null };
      const [detail, coverArt] = await Promise.all([
        fetchJson(`${MB}/release/${releaseId}?inc=artist-credits+labels+recordings&fmt=json`),
        fetchJson(`https://coverartarchive.org/release/${releaseId}`),
      ]);
      return {
        credits: parseAlbumCredits(detail),
        images: parseCoverArtImages(coverArt),
        source: 'MusicBrainz (CC0) + Cover Art Archive' as string | null,
      };
    }),

  releaseVariants: protectedProcedure.query(async ({ ctx }) => {
    const { tracks } = await loadLibrary(ctx.session.user.id);
    return { groups: groupReleaseVariants(tracks) };
  }),

  trackPopularity: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).default(25) }))
    .query(async ({ ctx, input }) => {
      const { tracks, plays } = await loadLibrary(ctx.session.user.id);
      return { popular: trackPopularity(tracks, plays, input.limit) };
    }),
};
