import type { CacheEntry } from './video-performance';

/** LRU eviction plan: oldest unpinned entries first until the cache
 * fits the cap. Pinned (active session) entries are never evicted;
 * if pinned alone exceed the cap the plan says so honestly. */
export function cacheEvictionPlan(
  entries: CacheEntry[],
  capBytes: number,
): { evict: string[]; keptBytes: number; overCapByPinnedBytes: number } {
  const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.bytes), 0);
  if (total <= capBytes) return { evict: [], keptBytes: total, overCapByPinnedBytes: 0 };
  const evictable = entries
    .filter((entry) => !entry.pinned)
    .sort((a, b) => a.lastUsedAtMs - b.lastUsedAtMs);
  const evict: string[] = [];
  let keptBytes = total;
  for (const entry of evictable) {
    if (keptBytes <= capBytes) break;
    evict.push(entry.key);
    keptBytes -= Math.max(0, entry.bytes);
  }
  return {
    evict,
    keptBytes,
    overCapByPinnedBytes: Math.max(0, keptBytes - capBytes),
  };
}
