import type { CachedDownload } from '@/lib/music-offline';
import { offlineStreamUrl } from '@/lib/offline-stream-url';
import { endpointUrl } from '@/lib/remote-servers/endpoint-url';
import { loadOfflineIndex } from './load-offline-index';
import { cacheName } from './music-offline-cache-cache-name';
import { saveOfflineIndex } from './save-offline-index';

export async function removeFromOfflineCache(download: CachedDownload): Promise<CachedDownload[]> {
  const cache = await caches.open(cacheName());
  await cache.delete(endpointUrl(offlineStreamUrl(download.trackId, download.quality)));
  const next = loadOfflineIndex().filter(
    (entry) => !(entry.trackId === download.trackId && entry.quality === download.quality),
  );
  saveOfflineIndex(next);
  return next;
}
