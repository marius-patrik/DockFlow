import type { CachedDownload } from '@/lib/music-offline';
import { endpointCredentials } from '@/lib/remote-servers/endpoint-credentials';
import { endpointUrl } from '@/lib/remote-servers/endpoint-url';
import { loadOfflineIndex } from './load-offline-index';
import { cacheName } from './music-offline-cache-cache-name';
import { saveOfflineIndex } from './save-offline-index';

export async function downloadToOfflineCache(
  item: { trackId: number; title: string; artist: string; album: string; url: string },
  quality: CachedDownload['quality'],
  collectionRefValue: string,
): Promise<CachedDownload> {
  const url = item.url.startsWith('/api/') ? endpointUrl(item.url) : item.url;
  const response = await fetch(url, { credentials: endpointCredentials() });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const blob = await response.blob();
  const cache = await caches.open(cacheName());
  await cache.put(
    url,
    new Response(blob, { headers: { 'content-type': blob.type || 'audio/mpeg' } }),
  );
  const existing = loadOfflineIndex();
  const prior = existing.find(
    (entry) => entry.trackId === item.trackId && entry.quality === quality,
  );
  const entry: CachedDownload = {
    trackId: item.trackId,
    title: item.title,
    artist: item.artist,
    album: item.album,
    quality,
    bytes: blob.size,
    downloadedAtMs: Date.now(),
    collections: [...new Set([...(prior?.collections ?? []), collectionRefValue])],
  };
  saveOfflineIndex([
    entry,
    ...existing.filter(
      (candidate) => !(candidate.trackId === item.trackId && candidate.quality === quality),
    ),
  ]);
  return entry;
}
