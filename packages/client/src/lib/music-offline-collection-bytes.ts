import {
  OFFLINE_QUALITIES,
  type OfflineQuality,
  type OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';
import { estimateOfflineBytes } from './estimate-offline-bytes';

export function collectionBytes(tracks: OfflineTrackLike[]): Record<OfflineQuality, number> {
  const totals = { original: 0, high: 0, normal: 0, low: 0 } as Record<OfflineQuality, number>;
  for (const track of tracks) {
    for (const quality of OFFLINE_QUALITIES) {
      totals[quality] += estimateOfflineBytes(track, quality);
    }
  }
  return totals;
}
