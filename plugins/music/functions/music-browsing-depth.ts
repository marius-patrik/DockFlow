/**
 * Library browsing depth (slice 36, .agents/notes/plans/music-browsing-depth.md):
 * album/artist/genre/composer pages, album-vs-track artist grouping,
 * folder tree, filter chips, column chooser, alphabet jump, grid
 * density — pure functions over library tracks, shared by panel,
 * server procedures and tests.
 */
import type { LibraryTrackLike } from './music-library';
export interface BrowsingTrack extends LibraryTrackLike {
  playCount?: number;
  explicit?: boolean;
  downloaded?: boolean;
  location?: string | null;
  bitrateKbps?: number | null;
}
export const LOSSLESS_FORMATS = new Set([
  'flac',
  'alac',
  'wav',
  'aiff',
  'ape',
  'dsf',
  'dff',
  'wv',
  'tta',
]);
export type ArtistGroupingMode = 'album' | 'track';
export interface BrowsingArtistGroup {
  name: string;
  trackCount: number;
  albumCount: number;
  totalDurationMs: number;
  artworkUrl: string | null;
}
export interface AlbumPage {
  album: string;
  artist: string;
  artworkUrl: string | null;
  discs: Array<{ discNo: number; tracks: BrowsingTrack[] }>;
  trackCount: number;
  totalDurationMs: number;
  credits: {
    composers: string[];
    genres: string[];
    years: number[];
    formats: string[];
    labels: string[];
    catalogueNumbers: string[];
  };
  moreByArtist: Array<{ album: string; artist: string; trackCount: number; year: number | null }>;
}
export interface ArtistPage {
  artist: string;
  trackCount: number;
  totalDurationMs: number;
  topTracks: BrowsingTrack[];
  albums: Array<{ album: string; trackCount: number; year: number | null }>;
  singlesAndEps: Array<{ album: string; trackCount: number; year: number | null }>;
  appearsOn: BrowsingTrack[];
  genres: string[];
  similarArtists: Array<{ name: string; sharedGenres: string[] }>;
}
export interface GenrePage {
  genre: string;
  trackCount: number;
  albums: Array<{ album: string; artist: string; trackCount: number }>;
  artists: string[];
  radioSeeds: BrowsingTrack[];
}
export interface ComposerPage {
  composer: string;
  trackCount: number;
  works: Array<{ work: string; tracks: BrowsingTrack[] }>;
  recordings: BrowsingTrack[];
}
export interface FolderNode {
  name: string;
  path: string;
  trackCount: number;
  totalDurationMs: number;
  trackIds: number[];
  children: FolderNode[];
}
export type FilterChip = 'lossless' | 'favourites' | 'downloaded' | 'explicit' | 'clean';
export const BROWSING_COLUMNS = [
  'title',
  'artist',
  'album',
  'year',
  'duration',
  'plays',
  'rating',
  'bitrate',
  'format',
  'bpm',
  'key',
  'size',
  'path',
] as const;
export type BrowsingColumn = (typeof BROWSING_COLUMNS)[number];
export type GridDensity = 'compact' | 'comfortable' | 'large';
