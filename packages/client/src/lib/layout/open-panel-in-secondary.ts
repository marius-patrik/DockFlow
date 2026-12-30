import type { PanelId } from '@/lib/layout/panel-registry';
import { openPanelInArea } from './edge-actions-open-panel-in-area';
import { panelArea } from './edge-areas';

export function openPanelInSecondary(id: PanelId) {
  openPanelInArea(panelArea, id);
}
