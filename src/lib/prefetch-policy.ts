/**
 * Prefetch policy (IMPROVEMENTS P0 #4): which panel chunks warm on
 * idle. Pure selection logic, unit-tested; loaders live in layout.ts.
 */
export type PrefetchStrategy = 'pinned' | 'recents' | 'all' | 'off';

/** >1 MB-class editor chunks: deferred last unless strategy is 'all'. */
export const HEAVY_PANELS = new Set([
  'editor',
  'document',
  'flow',
  'browser',
  'illustrator',
  'blender',
]);

export function panelIdsForPrefetch(
  strategy: PrefetchStrategy,
  pinned: string[],
  recents: string[],
  allPanelIds: readonly string[],
): string[] {
  if (strategy === 'off') return [];
  const wanted = strategy === 'all' ? [...allPanelIds] : strategy === 'recents' ? recents : pinned;
  const known = new Set(allPanelIds);
  const ids = [...new Set(wanted)].filter((id) => known.has(id));
  return ids.sort((a, b) => Number(HEAVY_PANELS.has(a)) - Number(HEAVY_PANELS.has(b)));
}
