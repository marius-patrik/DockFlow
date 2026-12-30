/**
 * Advertised subnet routes split by admin-console approval: a route is
 * approved when it appears in the self node's AllowedIPs (or
 * PrimaryRoutes) in `status --json`.
 */
export function routeApproval(
  advertised: string[],
  allowedIps: string[],
  primaryRoutes: string[] = [],
): { approvedRoutes: string[]; pendingRoutes: string[] } {
  const approved = new Set([...allowedIps, ...primaryRoutes]);
  return {
    approvedRoutes: advertised.filter((r) => approved.has(r)),
    pendingRoutes: advertised.filter((r) => !approved.has(r)),
  };
}
