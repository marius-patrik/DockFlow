/** One feature and the surfaces that can reach it (UX §2 three ways). */
export interface FeatureCoverageEntry {
  id: string;
  /** Reachable from visible UI (menu, sidebar, toolbar, panel). */
  visible: boolean;
  /** Reachable from the command palette / omnibar. */
  palette: boolean;
  /** Reachable from a context menu. */
  contextMenu: boolean;
}

/**
 * Three-ways coverage audit (UX §2): a feature is an orphan when any
 * leg — visible UI, command palette, context menu — cannot reach it,
 * or when its id is duplicated and one registration shadows another.
 * Returns orphan ids in entry order.
 */
export function featureCoverageOrphans(entries: FeatureCoverageEntry[]): string[] {
  const seen = new Set<string>();
  const orphans: string[] = [];
  for (const entry of entries) {
    const duplicate = seen.has(entry.id);
    seen.add(entry.id);
    if (duplicate || !entry.visible || !entry.palette || !entry.contextMenu) {
      orphans.push(entry.id);
    }
  }
  return orphans;
}
