import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  endpointCredentials,
  endpointUrl,
  getActiveRemoteServerId,
} from '@dockflow/lib/remote-servers/active-endpoint';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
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

// Per-server cache namespace: one server's downloads/index never
// surface under another. Same-origin keeps the legacy names.
function cacheName(): string {
  const serverId = getActiveRemoteServerId();
  return serverId ? `dockflow-music-offline-v1:${serverId}` : 'dockflow-music-offline-v1';
}

function indexKey(): string {
  const serverId = getActiveRemoteServerId();
  return serverId ? `dockflow.music.offline-index:${serverId}` : 'dockflow.music.offline-index';
}

export function loadOfflineIndex(): CachedDownload[] {
  try {
    return normalizeCachedDownloads(JSON.parse(readScopedMirror(indexKey()) ?? '[]'));
  } catch (error) {
    ignoreCaughtError(
      'read music offline index',
      error,
      'an unreadable offline index reads as empty',
    );
    return [];
  }
}

export function saveOfflineIndex(downloads: CachedDownload[]): void {
  writeScopedMirror(indexKey(), JSON.stringify(downloads));
}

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

export async function removeFromOfflineCache(download: CachedDownload): Promise<CachedDownload[]> {
  const cache = await caches.open(cacheName());
  await cache.delete(endpointUrl(offlineStreamUrl(download.trackId, download.quality)));
  const next = loadOfflineIndex().filter(
    (entry) => !(entry.trackId === download.trackId && entry.quality === download.quality),
  );
  saveOfflineIndex(next);
  return next;
}

export async function clearOfflineCache(): Promise<void> {
  await caches.delete(cacheName());
  saveOfflineIndex([]);
}
