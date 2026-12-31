import type { MergedContributions } from './toolbar';
import { mergedFor } from './toolbar-merged-for';

/** Contributions of a specific panel (not just the active one) — the
 * context menu uses this when the right-click target belongs to a
 * non-active panel/tab. */
export function getToolbarContributions(panelId: string | null): MergedContributions {
  return mergedFor(panelId);
}
