import type { SegmentCacheEntry } from './video-pipeline';

export function segmentCacheEviction(
  entries: SegmentCacheEntry[],
  quotaBytes: number,
): { evict: string[]; keptBytes: number; pinnedBytes: number; overQuotaByPinned: boolean } {
  const clean = entries.filter((e) => Number.isFinite(e.sizeBytes) && e.sizeBytes >= 0);
  const pinnedBytes = clean.filter((e) => e.pinned).reduce((sum, e) => sum + e.sizeBytes, 0);
  let keptBytes = clean.reduce((sum, e) => sum + e.sizeBytes, 0);
  const evict: string[] = [];
  const candidates = clean
    .filter((e) => !e.pinned)
    .sort((a, b) => a.lastUsedMs - b.lastUsedMs || a.key.localeCompare(b.key));
  for (const entry of candidates) {
    if (keptBytes <= quotaBytes) break;
    evict.push(entry.key);
    keptBytes -= entry.sizeBytes;
  }
  return { evict, keptBytes, pinnedBytes, overQuotaByPinned: pinnedBytes > quotaBytes };
}
