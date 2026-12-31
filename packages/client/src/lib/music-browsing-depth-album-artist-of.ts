import type { BrowsingTrack } from './music-browsing-depth';

export function albumArtistOf(track: BrowsingTrack): string {
  return track.albumArtist?.trim() || track.artist.trim() || 'Unknown artist';
}
