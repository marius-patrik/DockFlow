/**
 * In-process cache-aside (database.md §17; no Redis until measured
 * cross-instance need): delete-on-write invalidation with a TTL
 * backstop, single-flight loading so a hot key expiring under load
 * runs one loader, LRU eviction at a bounded size, and hit/miss
 * stats for the observability surface (§21). Authorization
 * decisions use a short TTL at the call site; keys are tenant-scoped
 * via `cacheKey`.
 */
export interface CacheAside<T> {
  get(key: string, loader: () => Promise<T>): Promise<T>;
  invalidate(key: string): void;
  invalidatePrefix(prefix: string): number;
  stats(): { hits: number; misses: number; entries: number; hitRatio: number };
}

export function createCacheAside<T>(options: {
  ttlMs: number;
  maxEntries: number;
  now?: () => number;
}): CacheAside<T> {
  const now = options.now ?? Date.now;
  const entries = new Map<string, { value: T; expiresAt: number }>();
  const inflight = new Map<string, Promise<T>>();
  let hits = 0;
  let misses = 0;

  return {
    async get(key, loader) {
      const cached = entries.get(key);
      if (cached && cached.expiresAt > now()) {
        hits += 1;
        entries.delete(key);
        entries.set(key, cached); // LRU touch
        return cached.value;
      }
      if (cached) entries.delete(key);
      const pending = inflight.get(key);
      if (pending) return pending;
      misses += 1;
      const load = loader()
        .then((value) => {
          entries.set(key, { value, expiresAt: now() + options.ttlMs });
          while (entries.size > options.maxEntries) {
            const oldest = entries.keys().next().value;
            if (oldest === undefined) break;
            entries.delete(oldest);
          }
          return value;
        })
        .finally(() => {
          inflight.delete(key);
        });
      inflight.set(key, load);
      return load;
    },
    invalidate(key) {
      entries.delete(key);
    },
    invalidatePrefix(prefix) {
      let removed = 0;
      for (const key of entries.keys()) {
        if (key.startsWith(prefix)) {
          entries.delete(key);
          removed += 1;
        }
      }
      return removed;
    },
    stats() {
      const total = hits + misses;
      return {
        hits,
        misses,
        entries: entries.size,
        hitRatio: total === 0 ? 0 : hits / total,
      };
    },
  };
}
