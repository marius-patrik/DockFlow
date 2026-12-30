/**
 * Pure library-browsing logic for the Music panel (slice 3,
 * .agents/plans/music-app.md): diacritics-insensitive in-library search,
 * sorting, album/artist grouping, library statistics, LRC synced-lyrics
 * parsing and playlist export. Shared by the panel, the server
 * statistics procedure and .dev/scripts/music-library-smoke.ts.
 */
import { deriveSortName } from '@dockflow/plugin-music/functions/music-metadata-depth/derive-sort-name';
import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import { splitArtists } from '@dockflow/plugin-music/functions/music-metadata-depth/split-artists';

export interface LibraryTrackLike {
  id: number;
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  artworkUrl: string | null;
  residency: string;
  format: string | null;
  sizeBytes: number | null;
  favourite: boolean;
  albumArtist?: string | undefined;
  composer?: string;
  genre?: string;
  year?: number | null | undefined;
  trackNo?: number | null;
  discNo?: number | null;
  rating?: number;
  bpm?: number | null;
  musicalKey?: string;
  loudnessLufs?: number | null;
  energy?: number | null;
  danceability?: number | null;
  valence?: number | null;
  createdAt: string | Date;
  extendedMetadata?: unknown;
}

export type LibrarySort =
  'title' | 'artist' | 'album' | 'duration' | 'dateAdded' | 'year' | 'rating' | 'genre';

/** Lowercase + strip diacritics so "yzomandias" matches "Yzomandias" and
 *  Czech/Slovak titles match without accents. */
export function foldLibraryText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function searchLibrary<T extends LibraryTrackLike>(tracks: T[], query: string): T[] {
  const folded = foldLibraryText(query);
  if (!folded) return tracks;
  const terms = folded.split(/\s+/);
  return tracks.filter((track) => {
    const extended = normalizeExtendedMetadata(track.extendedMetadata);
    const haystack = foldLibraryText(
      `${track.title} ${track.artist} ${track.album} ${track.albumArtist ?? ''} ${track.composer ?? ''} ${track.genre ?? ''} ${track.year ?? ''} ${track.musicalKey ?? ''} ${extended.artists.join(' ')} ${extended.label} ${extended.barcode} ${extended.catalogueNumber} ${extended.work} ${extended.movement} ${extended.conductor} ${extended.orchestra} ${extended.soloist} ${extended.genrePath.join(' ')}`,
    );
    return terms.every((term) => haystack.includes(term));
  });
}

function createdMs(track: LibraryTrackLike): number {
  const value =
    track.createdAt instanceof Date ? track.createdAt.getTime() : Date.parse(track.createdAt);
  return Number.isFinite(value) ? value : 0;
}

function artistSortKey(track: LibraryTrackLike): string {
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  return extended.artistSort || deriveSortName(track.albumArtist?.trim() || track.artist);
}
function albumSortKey(track: LibraryTrackLike): string {
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  return extended.albumSort || deriveSortName(track.album);
}
function titleSortKey(track: LibraryTrackLike): string {
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  return extended.titleSort || deriveSortName(track.title);
}

export function sortLibraryTracks<T extends LibraryTrackLike>(tracks: T[], sort: LibrarySort): T[] {
  const byText = (a: string, b: string) => foldLibraryText(a).localeCompare(foldLibraryText(b));
  return [...tracks].sort((a, b) => {
    switch (sort) {
      case 'artist':
        return (
          byText(artistSortKey(a), artistSortKey(b)) ||
          byText(albumSortKey(a), albumSortKey(b)) ||
          byText(titleSortKey(a), titleSortKey(b))
        );
      case 'album':
        return (
          byText(albumSortKey(a), albumSortKey(b)) ||
          byText(artistSortKey(a), artistSortKey(b)) ||
          byText(titleSortKey(a), titleSortKey(b))
        );
      case 'duration':
        return (a.durationMs ?? 0) - (b.durationMs ?? 0) || byText(a.title, b.title);
      case 'year':
        return (
          (b.year ?? 0) - (a.year ?? 0) ||
          byText(a.album, b.album) ||
          (a.trackNo ?? 0) - (b.trackNo ?? 0)
        );
      case 'rating':
        return (b.rating ?? 0) - (a.rating ?? 0) || byText(a.title, b.title);
      case 'genre':
        return (
          byText(a.genre ?? '', b.genre ?? '') ||
          byText(a.artist, b.artist) ||
          byText(a.title, b.title)
        );
      case 'dateAdded':
        return createdMs(b) - createdMs(a) || byText(a.title, b.title);
      default:
        return (
          byText(titleSortKey(a), titleSortKey(b)) || byText(artistSortKey(a), artistSortKey(b))
        );
    }
  });
}

export interface AlbumGroup<T extends LibraryTrackLike> {
  key: string;
  album: string;
  artist: string;
  artworkUrl: string | null;
  tracks: T[];
  totalDurationMs: number;
}

export function groupAlbums<T extends LibraryTrackLike>(tracks: T[]): AlbumGroup<T>[] {
  const groups = new Map<string, AlbumGroup<T>>();
  for (const track of tracks) {
    const album = track.album.trim() || 'Unknown album';
    const extended = normalizeExtendedMetadata(track.extendedMetadata);
    const various =
      extended.compilation ||
      ['various artists', 'various', 'va'].includes(
        foldLibraryText(track.albumArtist?.trim() ?? ''),
      );
    const albumArtist = various ? 'Various Artists' : track.albumArtist?.trim() || track.artist;
    const key = various
      ? `various|${foldLibraryText(album)}`
      : `${foldLibraryText(albumArtist)}|${foldLibraryText(album)}`;
    const group = groups.get(key) ?? {
      key,
      album,
      artist: albumArtist,
      artworkUrl: track.artworkUrl,
      tracks: [],
      totalDurationMs: 0,
    };
    group.tracks.push(track);
    group.totalDurationMs += track.durationMs ?? 0;
    if (!group.artworkUrl && track.artworkUrl) group.artworkUrl = track.artworkUrl;
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.tracks.sort(
      (a, b) => (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 9999) - (b.trackNo ?? 9999),
    );
  }
  return [...groups.values()].sort((a, b) =>
    foldLibraryText(albumSortKey(a.tracks[0] as LibraryTrackLike)).localeCompare(
      foldLibraryText(albumSortKey(b.tracks[0] as LibraryTrackLike)),
    ),
  );
}

export interface ArtistGroup<T extends LibraryTrackLike> {
  key: string;
  artist: string;
  artworkUrl: string | null;
  tracks: T[];
  albumCount: number;
  totalDurationMs: number;
}

export function groupArtists<T extends LibraryTrackLike>(tracks: T[]): ArtistGroup<T>[] {
  const groups = new Map<string, ArtistGroup<T>>();
  for (const track of tracks) {
    const extended = normalizeExtendedMetadata(track.extendedMetadata);
    const artists = extended.artists.length
      ? extended.artists
      : splitArtists(track.artist.trim() || 'Unknown artist');
    for (const artist of artists.length ? artists : ['Unknown artist']) {
      const key = foldLibraryText(artist);
      const group = groups.get(key) ?? {
        key,
        artist,
        artworkUrl: track.artworkUrl,
        tracks: [],
        albumCount: 0,
        totalDurationMs: 0,
      };
      if (!group.tracks.some((entry) => entry.id === track.id)) {
        group.tracks.push(track);
        group.totalDurationMs += track.durationMs ?? 0;
      }
      if (!group.artworkUrl && track.artworkUrl) group.artworkUrl = track.artworkUrl;
      groups.set(key, group);
    }
  }
  for (const group of groups.values()) {
    group.albumCount = new Set(group.tracks.map((t) => foldLibraryText(t.album))).size;
  }
  return [...groups.values()].sort((a, b) =>
    foldLibraryText(deriveSortName(a.artist)).localeCompare(
      foldLibraryText(deriveSortName(b.artist)),
    ),
  );
}

export interface LibraryStatistics {
  trackCount: number;
  albumCount: number;
  artistCount: number;
  favouriteCount: number;
  totalDurationMs: number;
  totalSizeBytes: number;
  byResidency: Record<string, number>;
  byFormat: Record<string, number>;
  byGenre: Record<string, number>;
  byDecade: Record<string, number>;
  ratedCount: number;
  averageRating: number;
}

export function libraryStatistics(tracks: LibraryTrackLike[]): LibraryStatistics {
  const byResidency: Record<string, number> = {};
  const byFormat: Record<string, number> = {};
  const byGenre: Record<string, number> = {};
  const byDecade: Record<string, number> = {};
  let ratedCount = 0;
  let ratingTotal = 0;
  let totalDurationMs = 0;
  let totalSizeBytes = 0;
  let favouriteCount = 0;
  for (const track of tracks) {
    totalDurationMs += track.durationMs ?? 0;
    totalSizeBytes += track.sizeBytes ?? 0;
    if (track.favourite) favouriteCount += 1;
    byResidency[track.residency] = (byResidency[track.residency] ?? 0) + 1;
    const format = (track.format ?? 'unknown').toLowerCase();
    byFormat[format] = (byFormat[format] ?? 0) + 1;
    const genre = track.genre?.trim() || 'Unknown genre';
    byGenre[genre] = (byGenre[genre] ?? 0) + 1;
    const decade = track.year ? `${Math.floor(track.year / 10) * 10}s` : 'Unknown decade';
    byDecade[decade] = (byDecade[decade] ?? 0) + 1;
    if ((track.rating ?? 0) > 0) {
      ratedCount += 1;
      ratingTotal += track.rating ?? 0;
    }
  }
  return {
    trackCount: tracks.length,
    albumCount: groupAlbums(tracks).length,
    artistCount: groupArtists(tracks).length,
    favouriteCount,
    totalDurationMs,
    totalSizeBytes,
    byResidency,
    byFormat,
    byGenre,
    byDecade,
    ratedCount,
    averageRating: ratedCount ? ratingTotal / ratedCount : 0,
  };
}

/** Most-played ranking from history counts (trackId -> plays). */
export function rankByPlays<T extends LibraryTrackLike>(
  tracks: T[],
  plays: Map<number, number>,
  limit = 50,
): Array<{ track: T; plays: number }> {
  return tracks
    .map((track) => ({ track, plays: plays.get(track.id) ?? 0 }))
    .filter((entry) => entry.plays > 0)
    .sort(
      (a, b) =>
        b.plays - a.plays ||
        foldLibraryText(a.track.title).localeCompare(foldLibraryText(b.track.title)),
    )
    .slice(0, limit);
}

export interface SyncedLyricLine {
  atMs: number;
  text: string;
}

/** Parse LRC synced lyrics ([mm:ss.xx] lines, multiple stamps per line). */
export function parseSyncedLyrics(lrc: string | null | undefined): SyncedLyricLine[] {
  if (!lrc) return [];
  const lines: SyncedLyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;
    const text = raw.replace(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g, '').trim();
    for (const stamp of stamps) {
      const minutes = Number(stamp[1]);
      const seconds = Number(stamp[2]);
      const fraction = stamp[3] ? Number(stamp[3].padEnd(3, '0')) : 0;
      lines.push({ atMs: minutes * 60_000 + seconds * 1000 + fraction, text });
    }
  }
  return lines.sort((a, b) => a.atMs - b.atMs);
}

/** Index of the lyric line active at positionMs (-1 before the first). */
export function activeLyricIndex(lines: SyncedLyricLine[], positionMs: number): number {
  let index = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if ((lines[i]?.atMs ?? Infinity) <= positionMs) index = i;
    else break;
  }
  return index;
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Export a track list as M3U8, CSV or JSON text (playlist/library export). */
export function exportTrackList(
  tracks: LibraryTrackLike[],
  format: 'm3u8' | 'csv' | 'json',
  name = 'Dockflow playlist',
): string {
  if (format === 'json') {
    return JSON.stringify(
      {
        name,
        tracks: tracks.map((t) => ({
          title: t.title,
          artist: t.artist,
          album: t.album,
          durationMs: t.durationMs,
          residency: t.residency,
          format: t.format,
          albumArtist: t.albumArtist ?? '',
          composer: t.composer ?? '',
          genre: t.genre ?? '',
          year: t.year ?? null,
          trackNo: t.trackNo ?? null,
          discNo: t.discNo ?? null,
          rating: t.rating ?? 0,
          bpm: t.bpm ?? null,
          musicalKey: t.musicalKey ?? '',
        })),
      },
      null,
      2,
    );
  }
  if (format === 'csv') {
    const rows = tracks.map((t) =>
      [
        t.title,
        t.artist,
        t.album,
        t.albumArtist ?? '',
        t.composer ?? '',
        t.genre ?? '',
        String(t.year ?? ''),
        String(t.trackNo ?? ''),
        String(t.discNo ?? ''),
        String(t.rating ?? 0),
        String(t.bpm ?? ''),
        t.musicalKey ?? '',
        String(t.durationMs ?? ''),
        t.residency,
        t.format ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
    return [
      'title,artist,album,albumArtist,composer,genre,year,trackNo,discNo,rating,bpm,musicalKey,durationMs,residency,format',
      ...rows,
    ].join('\n');
  }
  const lines = ['#EXTM3U', `#PLAYLIST:${name}`];
  for (const track of tracks) {
    const seconds = track.durationMs ? Math.round(track.durationMs / 1000) : -1;
    lines.push(`#EXTINF:${seconds},${track.artist} - ${track.title}`);
    lines.push(track.residency === 'server' ? `/api/music/stream/${track.id}` : track.title);
  }
  return lines.join('\n');
}
