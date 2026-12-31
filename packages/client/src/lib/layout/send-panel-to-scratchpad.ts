import { sendToScratchpad } from '@/lib/window-manager/send-to-scratchpad';
import { groupRect } from './group-rect';
import { minimizePanelById } from './minimize-panel-by-id';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { hideScratchpadPanel } from './workspaces-hide-scratchpad-panel';

/**
 * Send a panel to the scratchpad: it hides away and toggles back over
 * any workspace. Sending a shown scratchpad panel hides it again.
 */
export function sendPanelToScratchpad(id: string): boolean {
  const existing = windowsMeta.scratchpad.find((entry) => entry.panelId === id);
  if (existing?.shown) return hideScratchpadPanel(id);
  const panel = api?.getPanel(id);
  const minimized = windowsMeta.minimized.find((entry) => entry.panelId === id);
  if (!panel && !minimized) return false;
  const rect = panel ? groupRect(panel.group) : (minimized?.rect ?? null);
  if (panel && !minimizePanelById(id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
    scratchpad: sendToScratchpad(windowsMeta.scratchpad, id, rect),
  });
  syncStore();
  saveLayout();
  return true;
}
