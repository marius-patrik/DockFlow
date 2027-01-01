/**
 * Music slice 16: artist/album enrichment (.agents/requirements/music-app.md).
 * Pure logic over the owned library plus MusicBrainz / Cover Art Archive
 * / Wikidata / Wikipedia payloads (parsed here, fetched server-side):
 * release-variant grouping (deluxe/remaster/regional/explicit/clean),
 * explicit/clean badges from title markers, discography completeness and
 * missing-album detection against MusicBrainz release groups, followed
 * artists with new-release alerts, related artists from MusicBrainz
 * relations, album credits + booklet images, and track popularity from
 * the account's own play history. No new dependencies; every external
 * source is free and keyless, with attribution carried in the results.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface EnrichmentTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  genre: string;
  year: number | null;
  favourite: boolean;
  rating: number;
  artworkUrl: string | null;
}

export interface EnrichmentPlay {
  trackId: number | null;
  title: string;
  artist: string;
  playedAtMs: number;
}

export function foldEnrichmentText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export type ReleaseVariantKind =
  | 'standard'
  | 'deluxe'
  | 'remaster'
  | 'expanded'
  | 'anniversary'
  | 'explicit'
  | 'clean'
  | 'regional'
  | 'live'
  | 'acoustic';

export const VARIANT_PATTERNS: { kind: ReleaseVariantKind; pattern: RegExp }[] = [
  { kind: 'deluxe', pattern: /\bdeluxe\b/i },
  { kind: 'remaster', pattern: /\bremaster(?:ed)?\b/i },
  { kind: 'expanded', pattern: /\bexpanded\b/i },
  { kind: 'anniversary', pattern: /\banniversary\b/i },
  { kind: 'explicit', pattern: /\bexplicit\b/i },
  { kind: 'clean', pattern: /\bclean\b/i },
  { kind: 'live', pattern: /\blive\b/i },
  { kind: 'acoustic', pattern: /\bacoustic\b/i },
  {
    kind: 'regional',
    pattern: /\b(japanese|korean|european|uk|us|international|bonus track) (edition|version)\b/i,
  },
];

export function releaseVariantKind(title: string): ReleaseVariantKind {
  for (const { kind, pattern } of VARIANT_PATTERNS) {
    if (pattern.test(title)) return kind;
  }
  return 'standard';
}

/** Album title with variant/edition markers removed, for grouping and
 *  discography matching ("Zhůra (Deluxe)" and "Zhůra" are one release). */
export function albumBaseTitle(title: string): string {
  const stripped = title
    .replace(
      /[([][^)\]]*\b(deluxe|remaster(?:ed)?|expanded|anniversary|explicit|clean|edition|version|bonus|reissue|special|limited|collector'?s?)\b[^)\]]*[)\]]/gi,
      ' ',
    )
    .replace(/\s[-–—]\s*(deluxe|remaster(?:ed)?|expanded|anniversary|explicit|clean).*$/i, ' ')
    .replace(/\b(deluxe|remastered|expanded) edition\b/gi, ' ');
  return foldEnrichmentText(stripped) || foldEnrichmentText(title);
}

export type ExplicitBadge = 'explicit' | 'clean' | null;

/** Explicit/clean badge from the markers providers and taggers actually
 *  write into titles/albums ("Song (Explicit)", "Album [Clean]"). */
export function explicitBadge(title: string, album = ''): ExplicitBadge {
  const haystack = `${title} ${album}`;
  if (/[([]\s*explicit\s*[)\]]/i.test(haystack) || /\bexplicit version\b/i.test(haystack)) {
    return 'explicit';
  }
  if (/[([]\s*clean\s*[)\]]/i.test(haystack) || /\bclean version\b/i.test(haystack)) {
    return 'clean';
  }
  return null;
}

export interface LibraryAlbum {
  artist: string;
  album: string;
  baseTitle: string;
  year: number | null;
  trackCount: number;
  artworkUrl: string | null;
  variant: ReleaseVariantKind;
  badge: ExplicitBadge;
  trackIds: number[];
}

export function libraryAlbums(tracks: EnrichmentTrack[]): LibraryAlbum[] {
  const byKey = new Map<string, LibraryAlbum>();
  for (const track of tracks) {
    if (!track.album.trim()) continue;
    const artist = track.albumArtist.trim() || track.artist.trim();
    const key = `${foldEnrichmentText(artist)}|${foldEnrichmentText(track.album)}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.trackCount++;
      existing.trackIds.push(track.id);
      existing.artworkUrl ??= track.artworkUrl;
      if (existing.year === null) existing.year = track.year;
      continue;
    }
    byKey.set(key, {
      artist,
      album: track.album,
      baseTitle: albumBaseTitle(track.album),
      year: track.year,
      trackCount: 1,
      artworkUrl: track.artworkUrl,
      variant: releaseVariantKind(track.album),
      badge: explicitBadge('', track.album),
      trackIds: [track.id],
    });
  }
  return [...byKey.values()].sort(
    (a, b) => a.artist.localeCompare(b.artist) || (a.year ?? 0) - (b.year ?? 0),
  );
}

export interface ReleaseVariantGroup {
  artist: string;
  baseTitle: string;
  displayTitle: string;
  variants: LibraryAlbum[];
  /** The variant with the most tracks (deluxe usually wins over standard). */
  preferredAlbum: string;
}

export function groupReleaseVariants(tracks: EnrichmentTrack[]): ReleaseVariantGroup[] {
  const byKey = new Map<string, LibraryAlbum[]>();
  for (const album of libraryAlbums(tracks)) {
    const key = `${foldEnrichmentText(album.artist)}|${album.baseTitle}`;
    byKey.set(key, [...(byKey.get(key) ?? []), album]);
  }
  return [...byKey.values()]
    .filter((variants) => variants.length > 1)
    .map((variants) => {
      const sorted = [...variants].sort((a, b) => b.trackCount - a.trackCount);
      const standard = variants.find((variant) => variant.variant === 'standard');
      return {
        artist: variants[0]?.artist ?? '',
        baseTitle: variants[0]?.baseTitle ?? '',
        displayTitle: (standard ?? sorted[0])?.album ?? '',
        variants: sorted,
        preferredAlbum: sorted[0]?.album ?? '',
      };
    })
    .sort((a, b) => a.artist.localeCompare(b.artist));
}

/* ------------------------------------------------------------------ */
/* MusicBrainz payload parsing (fixtures in unit tests)                */
/* ------------------------------------------------------------------ */

export interface MbArtist {
  mbid: string;
  name: string;
  sortName: string;
  type: string;
  country: string;
  disambiguation: string;
  beginYear: number | null;
  endYear: number | null;
  ended: boolean;
  genres: string[];
  tags: string[];
  aliases: string[];
  wikidataId: string | null;
  wikipediaUrl: string | null;
  officialUrl: string | null;
  related: { name: string; mbid: string; relation: string }[];
  score: number;
}

export interface MbArtistJson {
  id?: string | undefined;
  name?: string | undefined;
  'sort-name'?: string;
  type?: string | undefined;
  country?: string;
  disambiguation?: string;
  score?: number;
  'life-span'?: { begin?: string; end?: string; ended?: boolean };
  genres?: { name?: string | undefined; count?: number }[];
  tags?: { name?: string | undefined; count?: number }[];
  aliases?: { name?: string | undefined }[];
  relations?: {
    type?: string | undefined;
    direction?: string;
    artist?: { id?: string | undefined; name?: string | undefined };
    url?: { resource?: string };
  }[];
}

function yearOf(date: string | undefined): number | null {
  const match = /^(\d{4})/.exec(date ?? '');
  return match ? Number(match[1]) : null;
}

export function parseMusicBrainzArtist(json: unknown): MbArtist | null {
  const artist = json as MbArtistJson | null;
  if (!artist?.id || !artist.name) return null;
  let wikidataId: string | null = null;
  let wikipediaUrl: string | null = null;
  let officialUrl: string | null = null;
  const related: MbArtist['related'] = [];
  for (const relation of artist.relations ?? []) {
    const resource = relation.url?.resource ?? '';
    if (relation.type === 'wikidata' && resource) {
      wikidataId = /Q\d+/.exec(resource)?.[0] ?? null;
    } else if (relation.type === 'wikipedia' && resource) {
      wikipediaUrl = resource;
    } else if (relation.type === 'official homepage' && resource) {
      officialUrl = resource;
    }
    if (relation.artist?.id && relation.artist.name) {
      related.push({
        name: relation.artist.name,
        mbid: relation.artist.id,
        relation: relation.type ?? 'related',
      });
    }
  }
  const byCount = (entries: { name?: string | undefined; count?: number }[] | undefined) =>
    [...(entries ?? [])]
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
      .map((entry) => entry.name ?? '')
      .filter(Boolean)
      .slice(0, 8);
  return {
    mbid: artist.id,
    name: artist.name,
    sortName: artist['sort-name'] ?? artist.name,
    type: artist.type ?? '',
    country: artist.country ?? '',
    disambiguation: artist.disambiguation ?? '',
    beginYear: yearOf(artist['life-span']?.begin),
    endYear: yearOf(artist['life-span']?.end),
    ended: Boolean(artist['life-span']?.ended),
    genres: byCount(artist.genres),
    tags: byCount(artist.tags),
    aliases: (artist.aliases ?? [])
      .map((alias) => alias.name ?? '')
      .filter(Boolean)
      .slice(0, 12),
    wikidataId,
    wikipediaUrl,
    officialUrl,
    related: related.slice(0, 24),
    score: artist.score ?? 0,
  };
}

/** Pick the best artist-search hit: exact folded name beats raw score. */
export function pickMusicBrainzArtist(json: unknown, wantedName: string): MbArtist | null {
  const artists = (json as { artists?: unknown[] } | null)?.artists ?? [];
  const parsed = artists
    .map((entry) => parseMusicBrainzArtist(entry))
    .filter((entry): entry is MbArtist => entry !== null);
  if (!parsed.length) return null;
  const wanted = foldEnrichmentText(wantedName);
  return (
    parsed.find((entry) => foldEnrichmentText(entry.name) === wanted) ??
    [...parsed].sort((a, b) => b.score - a.score)[0] ??
    null
  );
}

export interface MbReleaseGroup {
  mbid: string;
  title: string;
  baseTitle: string;
  primaryType: string;
  secondaryTypes: string[];
  firstReleaseDate: string;
  year: number | null;
}

export function parseReleaseGroups(json: unknown): MbReleaseGroup[] {
  const groups =
    (json as { 'release-groups'?: Record<string, unknown>[] } | null)?.['release-groups'] ?? [];
  return groups
    .filter((group) => typeof group.id === 'string' && typeof group.title === 'string')
    .map((group) => {
      const date =
        typeof group['first-release-date'] === 'string' ? group['first-release-date'] : '';
      return {
        mbid: group.id as string,
        title: group.title as string,
        baseTitle: albumBaseTitle(group.title as string),
        primaryType: typeof group['primary-type'] === 'string' ? group['primary-type'] : '',
        secondaryTypes: Array.isArray(group['secondary-types'])
          ? (group['secondary-types'] as unknown[]).filter(
              (entry): entry is string => typeof entry === 'string',
            )
          : [],
        firstReleaseDate: date,
        year: yearOf(date),
      };
    })
    .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title));
}

export interface DiscographyCompleteness {
  total: number;
  owned: number;
  percent: number;
  ownedGroups: (MbReleaseGroup & { libraryAlbum: string })[];
  missing: MbReleaseGroup[];
}

/** Owned = a library album by this artist whose base title matches the
 *  release group (variant suffixes ignored on both sides). */
export function discographyCompleteness(
  tracks: EnrichmentTrack[],
  artistName: string,
  releaseGroups: MbReleaseGroup[],
): DiscographyCompleteness {
  const foldedArtist = foldEnrichmentText(artistName);
  const ownedAlbums = libraryAlbums(tracks).filter(
    (album) => foldEnrichmentText(album.artist) === foldedArtist,
  );
  const ownedGroups: DiscographyCompleteness['ownedGroups'] = [];
  const missing: MbReleaseGroup[] = [];
  for (const group of releaseGroups) {
    const match = ownedAlbums.find((album) => album.baseTitle === group.baseTitle);
    if (match) ownedGroups.push({ ...group, libraryAlbum: match.album });
    else missing.push(group);
  }
  const total = releaseGroups.length;
  return {
    total,
    owned: ownedGroups.length,
    percent: total ? Math.round((ownedGroups.length / total) * 100) : 0,
    ownedGroups,
    missing: [...missing].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
  };
}

export interface AlbumCredits {
  mbid: string;
  title: string;
  artistCredit: string;
  date: string;
  country: string;
  barcode: string;
  asin: string;
  packaging: string;
  status: string;
  labels: { name: string; catalogNumber: string }[];
  trackCount: number;
}

export function parseAlbumCredits(json: unknown): AlbumCredits | null {
  const release = json as Record<string, unknown> | null;
  if (!release || typeof release.id !== 'string' || typeof release.title !== 'string') {
    return null;
  }
  const credits = Array.isArray(release['artist-credit'])
    ? (release['artist-credit'] as { name?: string | undefined; joinphrase?: string }[])
    : [];
  const labelInfo = Array.isArray(release['label-info'])
    ? (release['label-info'] as {
        'catalog-number'?: string;
        label?: { name?: string | undefined } | undefined;
      }[])
    : [];
  const media = Array.isArray(release.media) ? (release.media as { 'track-count'?: number }[]) : [];
  return {
    mbid: release.id,
    title: release.title,
    artistCredit: credits
      .map((credit) => `${credit.name ?? ''}${credit.joinphrase ?? ''}`)
      .join(''),
    date: typeof release.date === 'string' ? release.date : '',
    country: typeof release.country === 'string' ? release.country : '',
    barcode: typeof release.barcode === 'string' ? release.barcode : '',
    asin: typeof release.asin === 'string' ? release.asin : '',
    packaging: typeof release.packaging === 'string' ? release.packaging : '',
    status: typeof release.status === 'string' ? release.status : '',
    labels: labelInfo
      .map((entry) => ({
        name: entry.label?.name ?? '',
        catalogNumber: entry['catalog-number'] ?? '',
      }))
      .filter((entry) => entry.name),
    trackCount: media.reduce((sum, medium) => sum + (medium['track-count'] ?? 0), 0),
  };
}

export interface BookletImage {
  id: string;
  types: string[];
  comment: string;
  imageUrl: string;
  thumbnailUrl: string;
  isBooklet: boolean;
}

export function parseCoverArtImages(json: unknown): BookletImage[] {
  const images = (json as { images?: Record<string, unknown>[] } | null)?.images ?? [];
  return images
    .filter((image) => typeof image.image === 'string')
    .map((image) => {
      const types = Array.isArray(image.types)
        ? (image.types as unknown[]).filter((entry): entry is string => typeof entry === 'string')
        : [];
      const thumbnails = (image.thumbnails ?? {}) as Record<string, unknown>;
      return {
        id: String(image.id ?? ''),
        types,
        comment: typeof image.comment === 'string' ? image.comment : '',
        imageUrl: image.image as string,
        thumbnailUrl:
          typeof thumbnails['250'] === 'string'
            ? thumbnails['250']
            : typeof thumbnails.small === 'string'
              ? thumbnails.small
              : (image.image as string),
        isBooklet: types.some((type) => /booklet|liner|tray|medium/i.test(type)),
      };
    });
}

/** Wikidata entity -> Commons image filename (P18) + English Wikipedia title. */
export function parseWikidataArtist(
  json: unknown,
  wikidataId: string,
): {
  imageFile: string | null;
  wikipediaTitle: string | null;
} {
  const entity = (json as { entities?: Record<string, Record<string, unknown>> } | null)
    ?.entities?.[wikidataId];
  const claims = (entity?.claims ?? {}) as Record<
    string,
    { mainsnak?: { datavalue?: { value?: unknown } } }[]
  >;
  const imageValue = claims.P18?.[0]?.mainsnak?.datavalue?.value;
  const sitelinks = (entity?.sitelinks ?? {}) as Record<string, { title?: string }>;
  return {
    imageFile: typeof imageValue === 'string' ? imageValue : null,
    wikipediaTitle: sitelinks.enwiki?.title ?? null,
  };
}

export function commonsImageUrl(fileName: string, width = 640): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}?width=${width}`;
}

/* ------------------------------------------------------------------ */
/* Followed artists + new-release alerts                               */
/* ------------------------------------------------------------------ */

export interface FollowedArtist {
  name: string;
  mbid: string | null;
  /** ISO date the follow started; releases after this are alerts. */
  since: string;
}

export function parseFollowedArtists(raw: string | null): FollowedArtist[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is FollowedArtist =>
          Boolean(entry) &&
          typeof (entry as FollowedArtist).name === 'string' &&
          typeof (entry as FollowedArtist).since === 'string',
      )
      .map((entry) => ({
        name: entry.name,
        mbid: typeof entry.mbid === 'string' ? entry.mbid : null,
        since: entry.since,
      }))
      .slice(0, 200);
  } catch (error) {
    ignoreCaughtError(
      'parse followed artists',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}

export function toggleFollowedArtist(
  followed: FollowedArtist[],
  artist: { name: string; mbid: string | null },
  nowIso: string,
): FollowedArtist[] {
  const folded = foldEnrichmentText(artist.name);
  if (followed.some((entry) => foldEnrichmentText(entry.name) === folded)) {
    return followed.filter((entry) => foldEnrichmentText(entry.name) !== folded);
  }
  return [{ name: artist.name, mbid: artist.mbid, since: nowIso.slice(0, 10) }, ...followed].slice(
    0,
    200,
  );
}

export function newReleasesSince(
  releaseGroups: MbReleaseGroup[],
  sinceIso: string,
): MbReleaseGroup[] {
  return releaseGroups
    .filter((group) => group.firstReleaseDate && group.firstReleaseDate >= sinceIso)
    .sort((a, b) => b.firstReleaseDate.localeCompare(a.firstReleaseDate));
}

/* ------------------------------------------------------------------ */
/* Popularity + library overview                                       */
/* ------------------------------------------------------------------ */

export interface PopularTrack {
  track: EnrichmentTrack;
  plays: number;
  /** 0-100, log-scaled plays with favourite/rating lift. */
  score: number;
  badge: ExplicitBadge;
}

export function trackPopularity(
  tracks: EnrichmentTrack[],
  plays: EnrichmentPlay[],
  limit = 25,
): PopularTrack[] {
  const playCounts = new Map<number, number>();
  for (const play of plays) {
    if (play.trackId !== null)
      playCounts.set(play.trackId, (playCounts.get(play.trackId) ?? 0) + 1);
  }
  const maxPlays = Math.max(1, ...playCounts.values());
  return tracks
    .map((track) => {
      const count = playCounts.get(track.id) ?? 0;
      const playScore = (Math.log1p(count) / Math.log1p(maxPlays)) * 85;
      const score = Math.min(
        100,
        Math.round(playScore + (track.favourite ? 8 : 0) + track.rating * 1.4),
      );
      return { track, plays: count, score, badge: explicitBadge(track.title, track.album) };
    })
    .filter((entry) => entry.plays > 0 || entry.track.favourite || entry.track.rating > 0)
    .sort((a, b) => b.score - a.score || b.plays - a.plays)
    .slice(0, limit);
}

export interface ArtistLibrarySummary {
  artist: string;
  trackCount: number;
  albumCount: number;
  albums: LibraryAlbum[];
  genres: string[];
  years: { from: number | null; to: number | null };
  artworkUrl: string | null;
  plays: number;
}

export function artistLibrarySummary(
  tracks: EnrichmentTrack[],
  plays: EnrichmentPlay[],
  artistName: string,
): ArtistLibrarySummary {
  const folded = foldEnrichmentText(artistName);
  const own = tracks.filter(
    (track) =>
      foldEnrichmentText(track.albumArtist || track.artist) === folded ||
      foldEnrichmentText(track.artist) === folded,
  );
  const albums = libraryAlbums(own);
  const years = own.map((track) => track.year).filter((year): year is number => year !== null);
  return {
    artist: artistName,
    trackCount: own.length,
    albumCount: albums.length,
    albums,
    genres: [...new Set(own.map((track) => track.genre).filter(Boolean))].slice(0, 8),
    years: {
      from: years.length ? Math.min(...years) : null,
      to: years.length ? Math.max(...years) : null,
    },
    artworkUrl: own.find((track) => track.artworkUrl)?.artworkUrl ?? null,
    plays: plays.filter((play) => foldEnrichmentText(play.artist) === folded).length,
  };
}

export function libraryArtists(
  tracks: EnrichmentTrack[],
): { artist: string; tracks: number; albums: number }[] {
  const byArtist = new Map<string, { artist: string; tracks: number; albumKeys: Set<string> }>();
  for (const track of tracks) {
    const artist = (track.albumArtist || track.artist).trim();
    if (!artist) continue;
    const key = foldEnrichmentText(artist);
    const entry = byArtist.get(key) ?? { artist, tracks: 0, albumKeys: new Set<string>() };
    entry.tracks++;
    if (track.album.trim()) entry.albumKeys.add(foldEnrichmentText(track.album));
    byArtist.set(key, entry);
  }
  return [...byArtist.values()]
    .map((entry) => ({ artist: entry.artist, tracks: entry.tracks, albums: entry.albumKeys.size }))
    .sort((a, b) => b.tracks - a.tracks || a.artist.localeCompare(b.artist));
}

export function explicitCounts(tracks: EnrichmentTrack[]): { explicit: number; clean: number } {
  let explicit = 0;
  let clean = 0;
  for (const track of tracks) {
    const badge = explicitBadge(track.title, track.album);
    if (badge === 'explicit') explicit++;
    else if (badge === 'clean') clean++;
  }
  return { explicit, clean };
}
