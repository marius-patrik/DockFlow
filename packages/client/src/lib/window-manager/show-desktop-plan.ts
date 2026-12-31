import type { ShowDesktopPlan } from './desktop-ops';

/**
 * Show-desktop toggle plan. First press: minimize every visible
 * window panel, remember exactly those. Second press: restore the
 * remembered ones still minimized (panels closed meanwhile drop out),
 * clear the list. If nothing is visible but a restore list exists,
 * restore; if neither, no-op.
 */
export function showDesktopPlan(
  visiblePanelIds: string[],
  minimizedPanelIds: string[],
  restoreList: string[],
): ShowDesktopPlan {
  const minimized = new Set(minimizedPanelIds);
  const restorable = [...new Set(restoreList)].filter((id) => minimized.has(id));
  if (visiblePanelIds.length === 0 && restorable.length > 0) {
    return { minimize: [], restore: restorable, nextRestoreList: [] };
  }
  const minimize = [...new Set(visiblePanelIds)].filter((id) => !minimized.has(id));
  return { minimize, restore: [], nextRestoreList: minimize };
}
