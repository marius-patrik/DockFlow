import { cacheKey } from './cache-key';
import { createCacheAside } from './create-cache-aside';

/**
 * Settings read cache (database.md §17): per-account settings are
 * read on every shell load and written rarely. Delete-on-write in
 * the save mutation, TTL backstop, tenant + personal workspace
 * segment in every key (row 27 backfill), cross-instance invalidation via
 * `dockflow_cache_invalidate` NOTIFY (see
 * start-cache-invalidation-listener.ts).
 */
export interface CachedSettings {
  data: Record<string, unknown> | null;
  updatedAt: string | null;
  /** Record version (§10) the client sends back as `baseVersion`. */
  version: number | null;
}

export const settingsCache = createCacheAside<CachedSettings>({
  ttlMs: 30_000,
  maxEntries: 512,
});

export function settingsCacheKey(userId: string, workspaceId?: string): string {
  return cacheKey({
    tenantId: userId,
    ...(workspaceId ? { workspaceId } : {}),
    namespace: 'settings',
    version: 1,
    id: 'self',
  });
}
