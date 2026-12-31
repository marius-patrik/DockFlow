import { groupRect } from './group-rect';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function rememberFloatGeometry(panelId: string) {
  const panel = api?.getPanel(panelId);
  if (panel?.api.location.type !== 'floating') return;
  const rect = groupRect(panel.group);
  if (rect) {
    setWindowsMeta({
      ...windowsMeta,
      floatGeometry: { ...windowsMeta.floatGeometry, [panelId]: rect },
    });
  }
}
