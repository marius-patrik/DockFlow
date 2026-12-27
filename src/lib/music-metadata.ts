/**
 * Pure metadata logic for Music slice 6: tag normalisation, facet
 * grouping (genre/composer/year/decade), common-field detection for the
 * batch editor and filename-pattern parsing. Shared by panel, server
 * probe/editor procedures, smart playlists and smoke tests.
 */
import { foldLibraryText, type LibraryTrackLike } from './music-library';

export interface MusicMetadata {
  albumArtist: string;
  composer: string;
  genre: string;
  year: number | null;
  trackNo: number | null;
  discNo: number | null;
  rating: number;
  bpm: number | null;
  musicalKey: string;
}

export const EMPTY_MUSIC_METADATA: MusicMetadata = {
  albumArtist: '',
  composer: '',
  genre: '',
  year: null,
  trackNo: null,
  discNo: null,
  rating: 0,
  bpm: null,
  musicalKey: '',
};

export type MetadataTrackLike = LibraryTrackLike & {
  [K in keyof MusicMetadata]?: MusicMetadata[K] | undefined;
};

function cleanText(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function boundedInteger(value: unknown, min: number, max: number): number | null {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return null;
  const rounded = Math.round(number);
  return rounded >= min && rounded <= max ? rounded : null;
}

/** Extract a plausible release year from tag dates such as 1999-04-01. */
export function parseMusicYear(value: unknown): number | null {
  if (typeof value === 'number') return boundedInteger(value, 1000, 9999);
  const match = String(value ?? '').match(/\b(1\d{3}|20\d{2}|21\d{2})\b/);
  return match ? Number(match[1]) : null;
}

/** Parse ID3-style "3/12" track/disc values. */
export function parseMusicPosition(value: unknown): number | null {
  const match = String(value ?? '').match(/^\s*(\d{1,4})/);
  return match ? boundedInteger(Number(match[1]), 1, 9999) : null;
}

export function normalizeMusicMetadata(
  value: { [K in keyof MusicMetadata]?: MusicMetadata[K] | undefined } | null | undefined,
): MusicMetadata {
  return {
    albumArtist: cleanText(value?.albumArtist),
    composer: cleanText(value?.composer),
    genre: cleanText(value?.genre),
    year: parseMusicYear(value?.year),
    trackNo: boundedInteger(value?.trackNo, 1, 9999),
    discNo: boundedInteger(value?.discNo, 1, 999),
    rating: boundedInteger(value?.rating, 0, 5) ?? 0,
    bpm: boundedInteger(value?.bpm, 20, 400),
    musicalKey: cleanText(value?.musicalKey, 32),
  };
}

/** Map ffprobe format tags (ID3/Vorbis/MP4 names vary by container). */
export function metadataFromProbeTags(tags: Record<string, string>): MusicMetadata & {
  title?: string | undefined;
  artist?: string | undefined;
  album?: string | undefined;
  isrc?: string | undefined;
} {
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const found = Object.entries(tags).find(([name]) => name.toLowerCase() === key);
      if (found?.[1]?.trim()) return found[1].trim();
    }
    return undefined;
  };
  const ratingRaw = pick('rating', 'popularimeter', 'popm');
  const ratingNumber = ratingRaw ? Number(ratingRaw) : Number.NaN;
  return {
    title: pick('title'),
    artist: pick('artist'),
    album: pick('album'),
    isrc: pick('isrc'),
    ...normalizeMusicMetadata({
      albumArtist: pick('album_artist', 'albumartist', 'album artist', 'aart'),
      composer: pick('composer', 'wcom'),
      genre: pick('genre'),
      year: parseMusicYear(pick('date', 'year', 'originaldate', 'tyer', 'tdrc')),
      trackNo: parseMusicPosition(pick('track', 'tracknumber', 'trck')),
      discNo: parseMusicPosition(pick('disc', 'discnumber', 'tpos')),
      rating: Number.isFinite(ratingNumber)
        ? ratingNumber > 5
          ? Math.round((ratingNumber / 255) * 5)
          : ratingNumber
        : 0,
      bpm: boundedInteger(pick('bpm', 'tbpm'), 20, 400),
      musicalKey: pick('initialkey', 'musicalkey', 'key', 'tkey') ?? '',
    }),
  };
}

export type MusicFacet = 'genre' | 'composer' | 'year' | 'decade';

export interface MusicFacetGroup<T extends MetadataTrackLike> {
  key: string;
  label: string;
  tracks: T[];
  totalDurationMs: number;
  artworkUrl: string | null;
}

export function facetLabel(track: MetadataTrackLike, facet: MusicFacet): string {
  if (facet === 'genre') return track.genre?.trim() || 'Unknown genre';
  if (facet === 'composer') return track.composer?.trim() || 'Unknown composer';
  if (facet === 'decade')
    return track.year ? `${Math.floor(track.year / 10) * 10}s` : 'Unknown decade';
  return track.year ? String(track.year) : 'Unknown year';
}

export function groupMusicFacet<T extends MetadataTrackLike>(
  tracks: T[],
  facet: MusicFacet,
): MusicFacetGroup<T>[] {
  const groups = new Map<string, MusicFacetGroup<T>>();
  for (const track of tracks) {
    const label = facetLabel(track, facet);
    const key = foldLibraryText(label);
    const group = groups.get(key) ?? {
      key,
      label,
      tracks: [],
      totalDurationMs: 0,
      artworkUrl: track.artworkUrl,
    };
    group.tracks.push(track);
    group.totalDurationMs += track.durationMs ?? 0;
    if (!group.artworkUrl && track.artworkUrl) group.artworkUrl = track.artworkUrl;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (facet === 'year' || facet === 'decade') {
      const yearA = Number.parseInt(a.label, 10);
      const yearB = Number.parseInt(b.label, 10);
      if (Number.isFinite(yearA) && Number.isFinite(yearB)) return yearB - yearA;
      if (Number.isFinite(yearA)) return -1;
      if (Number.isFinite(yearB)) return 1;
    }
    return foldLibraryText(a.label).localeCompare(foldLibraryText(b.label));
  });
}

export const MUSIC_METADATA_FIELDS = [
  'title',
  'artist',
  'album',
  'albumArtist',
  'composer',
  'genre',
  'year',
  'trackNo',
  'discNo',
  'rating',
  'bpm',
  'musicalKey',
  'isrc',
  'artworkUrl',
  // Extended metadata (slice 29), stored in extended_metadata jsonb.
  'artists',
  'barcode',
  'catalogueNumber',
  'label',
  'copyright',
  'compilation',
  'work',
  'movement',
  'conductor',
  'orchestra',
  'soloist',
  'artistSort',
  'albumSort',
  'titleSort',
  'musicBrainzRecordingId',
  'musicBrainzReleaseId',
  'musicBrainzArtistId',
  'embeddedLyrics',
  'replayGainTrackGainDb',
  'replayGainTrackPeak',
  'replayGainAlbumGainDb',
  'replayGainAlbumPeak',
  'tagPlayCount',
] as const;
export type MusicMetadataField = (typeof MUSIC_METADATA_FIELDS)[number];

export type MusicMetadataPatch = Partial<
  Record<MusicMetadataField, string | number | boolean | null | undefined>
>;

/** Common values across a selection; differing fields are omitted. */
export function commonMusicMetadata(
  tracks: Array<Partial<Record<MusicMetadataField, string | number | boolean | null | undefined>>>,
): MusicMetadataPatch {
  const common: MusicMetadataPatch = {};
  for (const field of MUSIC_METADATA_FIELDS) {
    const first = tracks[0]?.[field] ?? null;
    if (tracks.every((track) => (track[field] ?? null) === first)) common[field] = first;
  }
  return common;
}

/** Normalise an editor patch, preserving explicit null clears. */
export function normalizeMusicMetadataPatch(patch: MusicMetadataPatch): MusicMetadataPatch {
  const normalized: MusicMetadataPatch = {};
  for (const field of MUSIC_METADATA_FIELDS) {
    if (!(field in patch)) continue;
    const value = patch[field];
    if (value == null) {
      normalized[field] =
        field === 'rating' || field === 'tagPlayCount'
          ? 0
          : field === 'compilation'
            ? false
            : field.startsWith('replayGain')
              ? null
              : null;
    } else if (field === 'compilation')
      normalized[field] = value === true || value === 'true' || value === 1;
    else if (field === 'tagPlayCount')
      normalized[field] = Math.min(1_000_000_000, Math.max(0, Math.round(Number(value)) || 0));
    else if (field.startsWith('replayGain')) {
      const numeric = Number(String(value).replace(/db$/i, '').trim());
      const peak = field.endsWith('Peak');
      normalized[field] = Number.isFinite(numeric)
        ? Math.min(peak ? 4 : 30, Math.max(peak ? 0 : -30, numeric))
        : null;
    } else if (field === 'year') normalized[field] = parseMusicYear(value);
    else if (field === 'trackNo' || field === 'discNo')
      normalized[field] = parseMusicPosition(value);
    else if (field === 'rating')
      normalized[field] = Math.min(5, Math.max(0, Math.round(Number(value)) || 0));
    else if (field === 'bpm')
      normalized[field] = Number.isFinite(Number(value))
        ? Math.min(400, Math.max(20, Math.round(Number(value))))
        : null;
    else
      normalized[field] = cleanText(
        value,
        field === 'artworkUrl'
          ? 2000
          : field === 'embeddedLyrics'
            ? 20000
            : field === 'artists'
              ? 1000
              : 500,
      );
  }
  if (typeof normalized.title === 'string' && !normalized.title) delete normalized.title;
  return normalized;
}

/**
 * Parse common filename patterns into tags. Supported separators are
 * "Artist - Album - 03 - Title", "03. Artist - Title" and
 * "Artist - Title"; unknown shapes only yield a cleaned title.
 */
export function metadataFromFilename(filename: string): {
  title: string;
  artist?: string;
  album?: string | undefined;
  trackNo?: number;
} {
  const stem = filename
    .replace(/\.[^.]+$/, '')
    .replace(/_/g, ' ')
    .trim();
  const parts = stem
    .split(/\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const numbered = stem.match(/^(\d{1,3})[.\s-]+(.+)$/);
  if (parts.length >= 4 && /^\d{1,3}$/.test(parts[2] ?? '')) {
    return {
      artist: parts[0],
      album: parts[1],
      trackNo: Number(parts[2]),
      title: parts.slice(3).join(' - '),
    };
  }
  if (numbered && parts.length >= 2) {
    const rest = (numbered[2] ?? '').split(/\s+-\s+/);
    if (rest.length >= 2) {
      return { trackNo: Number(numbered[1]), artist: rest[0], title: rest.slice(1).join(' - ') };
    }
  }
  if (parts.length >= 2) return { artist: parts[0], title: parts.slice(1).join(' - ') };
  return { title: stem };
}
