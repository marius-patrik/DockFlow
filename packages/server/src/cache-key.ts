/**
 * Tenant-scoped cache keys (database.md §17): every key carries the
 * tenant (workspace id where the row is workspace-owned, user id
 * until the workspace backfill) and a shape version, so a cached
 * value can never be served across a tenant boundary and a payload
 * shape change invalidates by bumping the version segment.
 */
export function cacheKey(input: {
  tenantId: string;
  namespace: string;
  version: number;
  id: string;
}): string {
  const tenantId = input.tenantId.trim();
  const namespace = input.namespace.trim();
  const id = input.id.trim();
  if (!tenantId || !namespace || !id) {
    throw new Error('cache key requires tenant, namespace and id');
  }
  return `${namespace}:v${input.version}:${tenantId}:${id}`;
}
