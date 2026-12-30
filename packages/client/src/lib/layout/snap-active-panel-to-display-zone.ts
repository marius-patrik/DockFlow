import { api } from './set-api';
import { snapPanelToDisplayZone } from './snap-panel-to-display-zone';

export function snapActivePanelToDisplayZone(index: number): boolean {
  const id = api?.activePanel?.id;
  return id ? snapPanelToDisplayZone(id, index) : false;
}
