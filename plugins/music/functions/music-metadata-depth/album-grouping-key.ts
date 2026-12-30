import { foldLibraryText } from '@dockflow/lib/fold-library-text';
import type { AlbumGroupingTrack } from './album-grouping';
import { isVariousArtists } from './is-various-artists';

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
