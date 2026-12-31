import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';
import type { PlaylistDetails, PlaylistPage } from './music-playlist-depth';
import { normalizeForMatch } from './normalize-for-match';
import { playlistStats } from './playlist-stats';

export function playlistPage(details: PlaylistDetails, tracks: ExportableTrack[]): PlaylistPage {
  const stats = playlistStats(tracks);
  const artists = new Set<string>();
  const albums = new Set<string>();
  const genres = new Set<string>();
  const decades = new Set<number>();
  for (const track of tracks) {
    if (track.artist) artists.add(normalizeForMatch(track.artist));
    if (track.album) albums.add(normalizeForMatch(`${track.artist} ${track.album}`));
    if (track.genre) genres.add(track.genre);
    if (track.year) decades.add(Math.floor(track.year / 10) * 10);
  }
  return {
    coverUrl: details.coverUrl,
    collageUrls: details.coverUrl ? [details.coverUrl] : stats.artworkUrls,
    description: details.description,
    folder: details.folder,
    pinned: details.pinned,
    visibility: details.visibility,
    collaborators: details.collaborators,
    stats: {
      ...stats,
      artistCount: artists.size,
      albumCount: albums.size,
      genres: [...genres].sort(),
      decades: [...decades].sort((a, b) => a - b),
    },
  };
}
