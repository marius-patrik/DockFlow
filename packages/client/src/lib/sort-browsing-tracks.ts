import type { BrowsingTrack } from './music-browsing-depth';
import { topTracks } from './music-browsing-depth-top-tracks';
import { sortLibraryTracks } from './sort-library-tracks';

export function sortBrowsingTracks(
  tracks: BrowsingTrack[],
  sort: 'playCount' | Parameters<typeof sortLibraryTracks>[1],
): BrowsingTrack[] {
  if (sort === 'playCount') return topTracks(tracks, tracks.length);
  return sortLibraryTracks(tracks, sort);
}
