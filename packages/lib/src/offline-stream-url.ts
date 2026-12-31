import type { OfflineQuality } from '@dockflow/lib/music/music-offline';

export function offlineStreamUrl(trackId: number, quality: OfflineQuality): string {
  return quality === 'original'
    ? `/api/music/stream/${trackId}`
    : `/api/music/stream/${trackId}?quality=${quality}`;
}
