/**
 * Tenant-scoped cache keys (database.md §17): every key carries the
 * tenant (user id until the workspace_id backfill lands on the row)
 * and a shape version, so a cached value can never be served across
 * a tenant boundary and a payload shape change invalidates by
 * bumping the version segment. Workspace-owned rows pass
 * `workspaceId`, which becomes its own `ws:` segment ahead of the
 * tenant so a whole workspace invalidates by prefix
 * (`createCacheAside.invalidatePrefix`) and no key is ever shared
 * across workspaces.
 */
export function cacheKey(input: {
  tenantId: string;
  workspaceId?: string;
  namespace: string;
  version: number;
  id: string;
}): string {
  const tenantId = input.tenantId.trim();
  const workspaceId = input.workspaceId?.trim();
  const namespace = input.namespace.trim();
  const id = input.id.trim();
  if (!tenantId || !namespace || !id) {
    throw new Error('cache key requires tenant, namespace and id');
  }
  if (input.workspaceId !== undefined && !workspaceId) {
    throw new Error('cache key workspace segment must not be empty');
  }
  const workspaceSegment = workspaceId ? `ws:${workspaceId}:` : '';
  return `${namespace}:v${input.version}:${workspaceSegment}${tenantId}:${id}`;
}
