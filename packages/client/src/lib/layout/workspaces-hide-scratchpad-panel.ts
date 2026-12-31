import { setScratchpadShown } from '@/lib/window-manager/set-scratchpad-shown';
import { groupRect } from './group-rect';
import { minimizePanelById } from './minimize-panel-by-id';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

/** Hide a shown scratchpad panel, keeping its entry + geometry. */
export function hideScratchpadPanel(id: string): boolean {
  const panel = api?.getPanel(id);
  const rect = panel ? groupRect(panel.group) : null;
  if (panel && !minimizePanelById(id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
    scratchpad: setScratchpadShown(windowsMeta.scratchpad, id, false, rect ?? undefined),
  });
  syncStore();
  saveLayout();
  return true;
}
