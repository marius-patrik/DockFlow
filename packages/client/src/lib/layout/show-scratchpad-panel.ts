import { scratchpadRect } from '@/lib/window-manager/scratchpad-rect';
import { setScratchpadShown } from '@/lib/window-manager/set-scratchpad-shown';
import { applyStackingOrder } from './apply-stacking-order';
import { floatingElements } from './floating-elements';
import { raiseFloatingWindow } from './raise-floating-window';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { toggleFloatPanelById } from './toggle-float-panel-by-id';
import { viewportRect } from './viewport-rect';
import { openPanelByWindowId } from './workspaces-open-panel-by-window-id';
import { placeFloatingGroup } from './workspaces-place-floating-group';

/** Show a scratchpad panel as a centred floating peer. */
export function showScratchpadPanel(id: string): boolean {
  const entry = windowsMeta.scratchpad.find((item) => item.panelId === id);
  if (!entry) return false;
  if (!api?.getPanel(id)) openPanelByWindowId(id);
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  if (panel.api.location.type !== 'floating') toggleFloatPanelById(id);
  const floated = api.getPanel(id);
  if (!floated) return false;
  const floating = api.groups.filter((group) => group.api.location.type === 'floating');
  const index = floating.findIndex((group) => group.panels.some((item) => item.id === id));
  const element = floatingElements()[index];
  if (element) element.style.display = '';
  const rect = scratchpadRect(entry.rect, viewportRect());
  placeFloatingGroup(floated.group, rect);
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((item) => item.panelId !== id),
    scratchpad: setScratchpadShown(windowsMeta.scratchpad, id, true, rect),
  });
  floated.api.setActive();
  raiseFloatingWindow(id);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
