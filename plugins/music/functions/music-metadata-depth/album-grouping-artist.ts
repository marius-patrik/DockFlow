import type { AlbumGroupingTrack } from './album-grouping';
import { isVariousArtists } from './is-various-artists';

export function albumGroupingArtist(track: AlbumGroupingTrack): string {
  if (isVariousArtists(track)) return 'Various Artists';
  return track.albumArtist?.trim() || track.artist;
}
