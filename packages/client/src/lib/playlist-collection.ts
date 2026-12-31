import type {
  OfflineCollection,
  OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';
import { makeCollection } from './music-offline-make-collection';

export function playlistCollection(
  playlist: { id: number; name: string; kind: string },
  tracks: OfflineTrackLike[],
): OfflineCollection {
  return makeCollection(
    playlist.kind === 'smart' ? 'smart' : 'playlist',
    String(playlist.id),
    playlist.name,
    tracks,
  );
}
