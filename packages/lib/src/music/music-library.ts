/**
 * Pure library-browsing logic for the Music panel (slice 3,
 * .agents/notes/plans/music-app.md): diacritics-insensitive in-library search,
 * sorting, album/artist grouping, library statistics, LRC synced-lyrics
 * parsing and playlist export. Shared by the panel, the server
 * statistics procedure and .dev/scripts/music-library-smoke.ts.
 */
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
export interface AlbumGroup<T extends LibraryTrackLike> {
  key: string;
  album: string;
  artist: string;
  artworkUrl: string | null;
  tracks: T[];
  totalDurationMs: number;
}
export interface ArtistGroup<T extends LibraryTrackLike> {
  key: string;
  artist: string;
  artworkUrl: string | null;
  tracks: T[];
  albumCount: number;
  totalDurationMs: number;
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
export interface SyncedLyricLine {
  atMs: number;
  text: string;
}

// Restored from origin/dev (packages/client/src/lib/music-library.ts):
// the strangler copy kept types/constants but dropped these bodies,
// which music components import from this module.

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
