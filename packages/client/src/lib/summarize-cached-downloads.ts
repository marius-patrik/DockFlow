import type {
  CachedDownload,
  OfflineQuality,
  OfflineStorageSummary,
} from '@dockflow/plugin-music/functions/music-offline';

export function summarizeCachedDownloads(downloads: CachedDownload[]): OfflineStorageSummary {
  const byCollection = new Map<string, { bytes: number; trackCount: number }>();
  const byQuality = { original: 0, high: 0, normal: 0, low: 0 } as Record<OfflineQuality, number>;
  let totalBytes = 0;
  for (const download of downloads) {
    totalBytes += download.bytes;
    byQuality[download.quality] += download.bytes;
    for (const ref of download.collections) {
      const entry = byCollection.get(ref) ?? { bytes: 0, trackCount: 0 };
      entry.bytes += download.bytes;
      entry.trackCount += 1;
      byCollection.set(ref, entry);
    }
  }
  return {
    totalBytes,
    trackCount: downloads.length,
    byCollection: [...byCollection.entries()]
      .map(([ref, entry]) => ({ ref, ...entry }))
      .sort((a, b) => b.bytes - a.bytes),
    byQuality,
  };
}
