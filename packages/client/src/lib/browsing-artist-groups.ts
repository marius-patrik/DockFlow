import { splitArtists } from '@dockflow/plugin-music/functions/music-metadata-depth/split-artists';
import { foldLibraryText } from './fold-library-text';
import type {
  ArtistGroupingMode,
  BrowsingArtistGroup,
  BrowsingTrack,
} from './music-browsing-depth';
import { albumArtistOf } from './music-browsing-depth-album-artist-of';
import { totalDuration } from './music-browsing-depth-total-duration';

/** Album-artist vs track-artist toggle: track mode splits featured
 *  credits so guests get their own group. */
export function browsingArtistGroups(
  tracks: BrowsingTrack[],
  mode: ArtistGroupingMode,
): BrowsingArtistGroup[] {
  const groups = new Map<string, { name: string; tracks: BrowsingTrack[] }>();
  for (const track of tracks) {
    const names =
      mode === 'album'
        ? [albumArtistOf(track)]
        : splitArtists(track.artist).length
          ? splitArtists(track.artist)
          : ['Unknown artist'];
    for (const name of names) {
      const key = foldLibraryText(name);
      const group = groups.get(key) ?? { name, tracks: [] };
      group.tracks.push(track);
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .map((group) => ({
      name: group.name,
      trackCount: group.tracks.length,
      albumCount: new Set(group.tracks.map((t) => foldLibraryText(t.album))).size,
      totalDurationMs: totalDuration(group.tracks),
      artworkUrl: group.tracks.find((t) => t.artworkUrl)?.artworkUrl ?? null,
    }))
    .sort((a, b) => foldLibraryText(a.name).localeCompare(foldLibraryText(b.name)));
}
