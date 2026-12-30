import { showDesktopPlan } from '@/lib/window-manager/show-desktop-plan';
import { listWindows } from './list-windows';
import { minimizePanelById } from './minimize-panel-by-id';
import { restoreMinimizedPanel } from './restore-minimized-panel';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

/** Show desktop: minimize every visible window; press again to restore. */
export function toggleShowDesktop(): boolean {
  if (!api) return false;
  const visible = listWindows()
    .filter((entry) => entry.mode !== 'minimized' && entry.mode !== 'edge')
    .flatMap((entry) => entry.panelIds);
  const plan = showDesktopPlan(
    visible,
    windowsMeta.minimized.map((entry) => entry.panelId),
    windowsMeta.showDesktopRestore,
  );
  if (plan.minimize.length === 0 && plan.restore.length === 0) return false;
  setWindowsMeta({ ...windowsMeta, showDesktopRestore: plan.nextRestoreList });
  for (const id of plan.minimize) minimizePanelById(id);
  for (const id of plan.restore) restoreMinimizedPanel(id);
  // Minimize/restore rewrite meta; re-assert the restore list.
  setWindowsMeta({ ...windowsMeta, showDesktopRestore: plan.nextRestoreList });
  syncStore();
  saveLayout();
  return true;
}
