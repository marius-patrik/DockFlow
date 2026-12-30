import { offlineStreamUrl } from '@dockflow/lib/offline-stream-url';
import { endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import type { CachedDownload } from '@dockflow/plugin-music/functions/music-offline';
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
