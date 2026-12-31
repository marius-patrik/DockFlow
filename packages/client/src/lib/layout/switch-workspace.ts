import { stickyPanelsToCarry } from '@/lib/window-manager/sticky-panels-to-carry';
import { applyStackingOrder } from './apply-stacking-order';
import { isValidBlob } from './is-valid-blob';
import { loadLayout } from './load-layout';
import { resetLayout } from './reset-layout';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setPreservingWindowsMeta } from './set-preserving-windows-meta';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { openPanelByWindowId } from './workspaces-open-panel-by-window-id';
import { strippedBlob } from './workspaces-stripped-blob';

export function switchWorkspace(id: string): boolean {
  if (!api || id === windowsMeta.activeWorkspaceId) return false;
  const target = windowsMeta.workspaces.find((slot) => slot.id === id);
  if (!target) return false;
  const current = strippedBlob();
  const workspaces = windowsMeta.workspaces.map((slot) =>
    slot.id === windowsMeta.activeWorkspaceId
      ? { ...slot, blob: current, tilingLayout: windowsMeta.tilingLayout }
      : slot,
  );
  const openIds = [
    ...(api?.groups ?? []).flatMap((group) => group.panels.map((panel) => panel.id)),
    ...windowsMeta.minimized.map((entry) => entry.panelId),
  ];
  const pending = [
    ...new Set([...target.pendingPanels, ...stickyPanelsToCarry(windowsMeta.sticky, openIds)]),
  ];
  setWindowsMeta({
    ...windowsMeta,
    workspaces: workspaces.map((slot) => (slot.id === id ? { ...slot, pendingPanels: [] } : slot)),
    activeWorkspaceId: id,
    tilingLayout: target.tilingLayout,
    minimized: [],
  });
  setPreservingWindowsMeta(true);
  try {
    if (target.blob && isValidBlob(target.blob)) loadLayout(target.blob);
    else resetLayout();
  } finally {
    setPreservingWindowsMeta(false);
  }
  for (const panelId of pending) openPanelByWindowId(panelId);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
