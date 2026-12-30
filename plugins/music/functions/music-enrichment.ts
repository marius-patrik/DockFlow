/**
 * Music slice 16: artist/album enrichment (.agents/notes/plans/music-app.md).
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
export type ExplicitBadge = 'explicit' | 'clean' | null;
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
export interface ReleaseVariantGroup {
  artist: string;
  baseTitle: string;
  displayTitle: string;
  variants: LibraryAlbum[];
  /** The variant with the most tracks (deluxe usually wins over standard). */
  preferredAlbum: string;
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
export interface MbReleaseGroup {
  mbid: string;
  title: string;
  baseTitle: string;
  primaryType: string;
  secondaryTypes: string[];
  firstReleaseDate: string;
  year: number | null;
}
export interface DiscographyCompleteness {
  total: number;
  owned: number;
  percent: number;
  ownedGroups: (MbReleaseGroup & { libraryAlbum: string })[];
  missing: MbReleaseGroup[];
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
export interface BookletImage {
  id: string;
  types: string[];
  comment: string;
  imageUrl: string;
  thumbnailUrl: string;
  isBooklet: boolean;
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
