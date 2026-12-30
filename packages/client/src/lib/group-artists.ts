import { deriveSortName } from '@dockflow/plugin-music/functions/music-metadata-depth/derive-sort-name';
import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import { splitArtists } from '@dockflow/plugin-music/functions/music-metadata-depth/split-artists';
import { foldLibraryText } from './fold-library-text';
import type { ArtistGroup, LibraryTrackLike } from './music-library';

export function groupArtists<T extends LibraryTrackLike>(tracks: T[]): ArtistGroup<T>[] {
  const groups = new Map<string, ArtistGroup<T>>();
  for (const track of tracks) {
    const extended = normalizeExtendedMetadata(track.extendedMetadata);
    const artists = extended.artists.length
      ? extended.artists
      : splitArtists(track.artist.trim() || 'Unknown artist');
    for (const artist of artists.length ? artists : ['Unknown artist']) {
      const key = foldLibraryText(artist);
      const group = groups.get(key) ?? {
        key,
        artist,
        artworkUrl: track.artworkUrl,
        tracks: [],
        albumCount: 0,
        totalDurationMs: 0,
      };
      if (!group.tracks.some((entry) => entry.id === track.id)) {
        group.tracks.push(track);
        group.totalDurationMs += track.durationMs ?? 0;
      }
      if (!group.artworkUrl && track.artworkUrl) group.artworkUrl = track.artworkUrl;
      groups.set(key, group);
    }
  }
  for (const group of groups.values()) {
    group.albumCount = new Set(group.tracks.map((t) => foldLibraryText(t.album))).size;
  }
  return [...groups.values()].sort((a, b) =>
    foldLibraryText(deriveSortName(a.artist)).localeCompare(
      foldLibraryText(deriveSortName(b.artist)),
    ),
  );
}
