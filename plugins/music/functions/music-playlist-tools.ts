import type { MatchableTrack } from './music-playlist-io';

export interface ExportableTrack extends MatchableTrack {
  artworkUrl?: string | null;
  sizeBytes?: number | null;
  format?: string | null;
  year?: number | null;
  rating?: number | null;
  bpm?: number | null;
  genre?: string;
  residency?: string;
}

export const PLAYLIST_SORT_FIELDS = [
  'title',
  'artist',
  'album',
  'year',
  'duration',
  'rating',
  'bpm',
  'genre',
] as const;

export type PlaylistSortField = (typeof PLAYLIST_SORT_FIELDS)[number];

export const LOSSLESS_FORMATS = new Set(['flac', 'alac', 'wav', 'aiff', 'ape', 'wv', 'dsf', 'dff']);
export { playlistStats } from '../../../packages/client/src/lib/playlist-stats';
