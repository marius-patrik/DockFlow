import { foldLibraryText } from '@dockflow/lib/fold-library-text';
import type { AlbumGroupingTrack } from './album-grouping';
import { normalizeExtendedMetadata } from './normalize-extended-metadata';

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
