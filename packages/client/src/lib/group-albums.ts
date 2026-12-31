import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/normalize-extended-metadata';
import { foldLibraryText } from './fold-library-text';
import type { AlbumGroup, LibraryTrackLike } from './music-library';
import { albumSortKey } from './music-library-album-sort-key';

export function groupAlbums<T extends LibraryTrackLike>(tracks: T[]): AlbumGroup<T>[] {
  const groups = new Map<string, AlbumGroup<T>>();
  for (const track of tracks) {
    const album = track.album.trim() || 'Unknown album';
    const extended = normalizeExtendedMetadata(track.extendedMetadata);
    const various =
      extended.compilation ||
      ['various artists', 'various', 'va'].includes(
        foldLibraryText(track.albumArtist?.trim() ?? ''),
      );
    const albumArtist = various ? 'Various Artists' : track.albumArtist?.trim() || track.artist;
    const key = various
      ? `various|${foldLibraryText(album)}`
      : `${foldLibraryText(albumArtist)}|${foldLibraryText(album)}`;
    const group = groups.get(key) ?? {
      key,
      album,
      artist: albumArtist,
      artworkUrl: track.artworkUrl,
      tracks: [],
      totalDurationMs: 0,
    };
    group.tracks.push(track);
    group.totalDurationMs += track.durationMs ?? 0;
    if (!group.artworkUrl && track.artworkUrl) group.artworkUrl = track.artworkUrl;
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.tracks.sort(
      (a, b) => (a.discNo ?? 1) - (b.discNo ?? 1) || (a.trackNo ?? 9999) - (b.trackNo ?? 9999),
    );
  }
  return [...groups.values()].sort((a, b) =>
    foldLibraryText(albumSortKey(a.tracks[0] as LibraryTrackLike)).localeCompare(
      foldLibraryText(albumSortKey(b.tracks[0] as LibraryTrackLike)),
    ),
  );
}
