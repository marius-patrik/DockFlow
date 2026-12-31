import type { SnapZone } from '@/lib/window-manager/window-types';
import { api } from './set-api';
import { snapPanelById } from './snap-panel-by-id';

export function snapActivePanel(zone: SnapZone): boolean {
  const id = api?.activePanel?.id;
  return id ? snapPanelById(id, zone) : false;
}
