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
