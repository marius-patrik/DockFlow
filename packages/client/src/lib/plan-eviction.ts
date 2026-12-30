import type { CachedDownload } from '@dockflow/plugin-music/functions/music-offline';

/** Oldest-first eviction plan to fit a byte cap (0/negative = no cap). */
export function planEviction(downloads: CachedDownload[], capBytes: number): CachedDownload[] {
  if (capBytes <= 0) return [];
  let total = downloads.reduce((sum, download) => sum + download.bytes, 0);
  if (total <= capBytes) return [];
  const evict: CachedDownload[] = [];
  for (const download of [...downloads].sort((a, b) => a.downloadedAtMs - b.downloadedAtMs)) {
    if (total <= capBytes) break;
    evict.push(download);
    total -= download.bytes;
  }
  return evict;
}
