import { applyStackingOrder } from './apply-stacking-order';
import { floatGroup } from './float-group';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';

/** Picture-in-picture: small floating window, bottom-right, on top. */
export function pictureInPicturePanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const area = viewportRect();
  const width = Math.min(420, Math.round(area.width * 0.32));
  const height = Math.round((width * 9) / 16) + 36;
  const rect = {
    x: area.x + area.width - width - 16,
    y: area.y + area.height - height - 16,
    width,
    height,
  };
  if (panel.api.location.type === 'edge') floatGroup(panel.group);
  api.addFloatingGroup(panel, rect);
  if (!windowsMeta.alwaysOnTop.includes(id)) {
    setWindowsMeta({ ...windowsMeta, alwaysOnTop: [...windowsMeta.alwaysOnTop, id] });
  }
  panel.api.setActive();
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
