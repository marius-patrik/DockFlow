import { foldLibraryText } from '../music-library';
import { normalizeExtendedMetadata } from './normalize-extended-metadata';

export interface AlbumGroupingTrack {
  artist: string;
  album: string;
  albumArtist?: string | undefined;
  extendedMetadata?: unknown;
}

const VARIOUS_ARTISTS = new Set([
  'various artists',
  'various artist',
  'various',
  'va',
  'v a',
  'ruzni interpreti',
  'různí interpreti',
  'rozni interpreti',
  'rôzni interpreti',
]);

export function isVariousArtists(track: AlbumGroupingTrack): boolean {
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  if (extended.compilation) return true;
  const albumArtist = foldLibraryText(track.albumArtist?.trim() ?? '');
  return VARIOUS_ARTISTS.has(albumArtist);
}

/**
 * Album identity: compilations and Various Artists releases group by
 * album alone (track artists differ per song); everything else groups
 * by album artist + album. Disc numbers order tracks inside the
 * group, they never split it.
 */
export function albumGroupingKey(track: AlbumGroupingTrack): string {
  const album = foldLibraryText(track.album.trim() || 'Unknown album');
  if (isVariousArtists(track)) return `various|${album}`;
  const albumArtist = track.albumArtist?.trim() || track.artist;
  return `${foldLibraryText(albumArtist)}|${album}`;
}

export function albumGroupingArtist(track: AlbumGroupingTrack): string {
  if (isVariousArtists(track)) return 'Various Artists';
  return track.albumArtist?.trim() || track.artist;
}
