import type {
  OfflinePlan,
  OfflinePlanItem,
  OfflineQuality,
  OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';
import { estimateOfflineBytes } from './estimate-offline-bytes';
import { offlineStreamUrl } from './offline-stream-url';

export function buildOfflinePlan(tracks: OfflineTrackLike[], quality: OfflineQuality): OfflinePlan {
  const items: OfflinePlanItem[] = [];
  const skipped: OfflinePlan['skipped'] = [];
  for (const track of tracks) {
    if (track.residency !== 'server') {
      skipped.push({ trackId: track.id, title: track.title, reason: 'not-server-resident' });
      continue;
    }
    items.push({
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      url: offlineStreamUrl(track.id, quality),
      estimatedBytes: estimateOfflineBytes(track, quality),
    });
  }
  return { items, skipped, totalBytes: items.reduce((sum, item) => sum + item.estimatedBytes, 0) };
}
