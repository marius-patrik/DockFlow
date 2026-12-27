import {
  type CachedDownload,
  normalizeCachedDownloads,
  offlineStreamUrl,
} from '@/lib/music-offline';

/**
 * Music slice 19: client offline cache over the Cache Storage API.
 * Audio bytes live in `dockflow-music-offline-v1` keyed by stream URL
 * (quality included); the index (titles, sizes, collection refs)
 * lives in localStorage so the view renders without opening blobs.
 */

const CACHE_NAME = 'dockflow-music-offline-v1';
const INDEX_KEY = 'dockflow.music.offline-index';

export function loadOfflineIndex(): CachedDownload[] {
  try {
    return normalizeCachedDownloads(JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function saveOfflineIndex(downloads: CachedDownload[]): void {
  localStorage.setItem(INDEX_KEY, JSON.stringify(downloads));
}

export async function downloadToOfflineCache(
  item: { trackId: number; title: string; artist: string; album: string; url: string },
  quality: CachedDownload['quality'],
  collectionRefValue: string,
): Promise<CachedDownload> {
  const response = await fetch(item.url, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const blob = await response.blob();
  const cache = await caches.open(CACHE_NAME);
  await cache.put(
    item.url,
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

export async function removeFromOfflineCache(download: CachedDownload): Promise<CachedDownload[]> {
  const cache = await caches.open(CACHE_NAME);
  await cache.delete(offlineStreamUrl(download.trackId, download.quality));
  const next = loadOfflineIndex().filter(
    (entry) => !(entry.trackId === download.trackId && entry.quality === download.quality),
  );
  saveOfflineIndex(next);
  return next;
}

export async function clearOfflineCache(): Promise<void> {
  await caches.delete(CACHE_NAME);
  saveOfflineIndex([]);
}

/** Playback source for a downloaded track, if present in the cache. */
export async function offlineObjectUrl(
  trackId: number,
  quality: CachedDownload['quality'],
): Promise<string | null> {
  const cache = await caches.open(CACHE_NAME);
  const response = await cache.match(offlineStreamUrl(trackId, quality));
  if (!response) return null;
  return URL.createObjectURL(await response.blob());
}
