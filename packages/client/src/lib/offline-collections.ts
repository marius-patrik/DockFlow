import type {
  OfflineCollection,
  OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';
import { makeCollection } from './music-offline-make-collection';

/** Album / artist / favourites collections from the library, largest
 *  first within each kind; playlists are appended by the caller. */
export function offlineCollections(tracks: OfflineTrackLike[]): OfflineCollection[] {
  const albums = new Map<string, OfflineTrackLike[]>();
  const artists = new Map<string, OfflineTrackLike[]>();
  for (const track of tracks) {
    if (track.album) {
      const list = albums.get(track.album) ?? [];
      list.push(track);
      albums.set(track.album, list);
    }
    const artist = track.albumArtist || track.artist;
    if (artist) {
      const list = artists.get(artist) ?? [];
      list.push(track);
      artists.set(artist, list);
    }
  }
  const bySize = (a: OfflineCollection, b: OfflineCollection) =>
    b.totalBytes.original - a.totalBytes.original || a.label.localeCompare(b.label);
  const collections: OfflineCollection[] = [
    ...[...albums.entries()].map(([album, list]) => makeCollection('album', album, album, list)),
    ...[...artists.entries()].map(([artist, list]) =>
      makeCollection('artist', artist, artist, list),
    ),
  ];
  const favourites = tracks.filter((track) => track.favourite);
  if (favourites.length > 0) {
    collections.push(makeCollection('favourites', '', 'Favourites', favourites));
  }
  return collections.sort((a, b) => a.kind.localeCompare(b.kind) || bySize(a, b));
}
