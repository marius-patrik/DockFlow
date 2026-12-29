/** One feature and the three ways a user can reach it (UX §2). */
export interface FeatureReachabilityEntry {
  id: string;
  /** Reachable from visible UI (menu, sidebar, panel, form row). */
  visibleUi: boolean;
  /** Reachable from the command palette / omnibar. */
  palette: boolean;
  /** Reachable from a context menu. */
  contextMenu: boolean;
}

export interface FeatureReachabilityOrphan {
  id: string;
  missing: Array<'visibleUi' | 'palette' | 'contextMenu'>;
}

/**
 * Three-ways audit (UX §2): a feature is an orphan when any leg —
 * visible UI, command palette, context menu — cannot reach it.
 * Returns one orphan per incomplete feature, in entry order.
 */
export function featureReachabilityOrphans(
  entries: readonly FeatureReachabilityEntry[],
): FeatureReachabilityOrphan[] {
  const orphans: FeatureReachabilityOrphan[] = [];
  for (const entry of entries) {
    const missing: FeatureReachabilityOrphan['missing'] = [];
    if (!entry.visibleUi) missing.push('visibleUi');
    if (!entry.palette) missing.push('palette');
    if (!entry.contextMenu) missing.push('contextMenu');
    if (missing.length > 0) orphans.push({ id: entry.id, missing });
  }
  return orphans;
}
