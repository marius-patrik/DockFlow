/** The three discovery legs of one feature (UX §2). */
export interface FeatureReachability {
  /** Every feature that must be reachable. */
  featureIds: readonly string[];
  /** Ids reachable from visible UI (menus, sidebar, tab-group "+"). */
  visibleIds: readonly string[];
  /** Ids reachable from the command palette. */
  paletteIds: readonly string[];
  /** Ids reachable from a context menu. */
  contextIds: readonly string[];
}

/**
 * Features missing any of the three discovery legs, in feature order,
 * each named once with the legs it lacks (`files:context`). Zero
 * orphans is the flip condition for the three-ways checklist box.
 */
export function featureReachabilityOrphans(input: FeatureReachability): string[] {
  const visible = new Set(input.visibleIds);
  const palette = new Set(input.paletteIds);
  const context = new Set(input.contextIds);
  const orphans: string[] = [];
  for (const id of new Set(input.featureIds)) {
    const missing = [
      ...(visible.has(id) ? [] : ['visible']),
      ...(palette.has(id) ? [] : ['palette']),
      ...(context.has(id) ? [] : ['context']),
    ];
    if (missing.length > 0) orphans.push(`${id}:${missing.join('+')}`);
  }
  return orphans;
}
