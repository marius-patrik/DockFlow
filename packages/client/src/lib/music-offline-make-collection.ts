import type {
  OfflineCollection,
  OfflineScopeKind,
  OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';
import { collectionBytes } from './music-offline-collection-bytes';

export function makeCollection(
  kind: OfflineScopeKind,
  key: string,
  label: string,
  tracks: OfflineTrackLike[],
): OfflineCollection {
  const downloadable = tracks.filter((track) => track.residency === 'server');
  return {
    kind,
    key,
    label,
    trackIds: tracks.map((track) => track.id),
    downloadableIds: downloadable.map((track) => track.id),
    totalBytes: collectionBytes(downloadable),
  };
}
