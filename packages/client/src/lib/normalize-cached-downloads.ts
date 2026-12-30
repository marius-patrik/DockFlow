import { isOfflineQuality } from './is-offline-quality';
import type { CachedDownload } from '@dockflow/plugin-music/functions/music-offline';

/** Junk-tolerant parse of the client-cache index (localStorage). */
export function normalizeCachedDownloads(value: unknown): CachedDownload[] {
  if (!Array.isArray(value)) return [];
  const seen = new Map<string, CachedDownload>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const trackId = Number(raw.trackId);
    if (!Number.isInteger(trackId) || trackId <= 0) continue;
    if (!isOfflineQuality(raw.quality)) continue;
    seen.set(`${trackId}:${raw.quality}`, {
      trackId,
      title: typeof raw.title === 'string' ? raw.title.slice(0, 300) : '',
      artist: typeof raw.artist === 'string' ? raw.artist.slice(0, 300) : '',
      album: typeof raw.album === 'string' ? raw.album.slice(0, 300) : '',
      quality: raw.quality,
      bytes: Math.max(0, Math.round(Number(raw.bytes) || 0)),
      downloadedAtMs: Math.max(0, Math.round(Number(raw.downloadedAtMs) || 0)),
      collections: Array.isArray(raw.collections)
        ? raw.collections.filter((item): item is string => typeof item === 'string').slice(0, 50)
        : [],
    });
  }
  return [...seen.values()].sort((a, b) => b.downloadedAtMs - a.downloadedAtMs);
}
