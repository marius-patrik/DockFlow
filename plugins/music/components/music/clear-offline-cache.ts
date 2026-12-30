import { cacheName } from './music-offline-cache-cache-name';
import { saveOfflineIndex } from './save-offline-index';

export async function clearOfflineCache(): Promise<void> {
  await caches.delete(cacheName());
  saveOfflineIndex([]);
}
