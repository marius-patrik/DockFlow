import { api } from './set-api';
import { syncStore } from './sync-store';

export function splitPanelById(direction: 'right' | 'below', id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel || panel.group.panels.length <= 1) return false;
  const group = api.addGroup({ referencePanel: panel, direction });
  panel.api.moveTo({ group });
  panel.api.setActive();
  syncStore();
  return true;
}
