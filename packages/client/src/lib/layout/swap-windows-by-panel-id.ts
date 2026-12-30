import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Swap two windows' panels (drag tiled header onto another window). */
export function swapWindowsByPanelId(sourcePanelId: string, targetPanelId: string): boolean {
  if (!api || sourcePanelId === targetPanelId) return false;
  const source = api.getPanel(sourcePanelId)?.group;
  const target = api.getPanel(targetPanelId)?.group;
  if (!source || !target || source === target) return false;
  const sourcePanels = [...source.panels];
  const targetPanels = [...target.panels];
  for (const panel of sourcePanels) panel.api.moveTo({ group: target, skipSetActive: true });
  for (const panel of targetPanels) panel.api.moveTo({ group: source, skipSetActive: true });
  api.getPanel(sourcePanelId)?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}
