import type { PanelId } from '@/lib/layout/panel-registry';
import { openPanelInArea } from './edge-actions-open-panel-in-area';
import { sidebarArea } from './edge-areas';

export function openPanelInSecondarySidebar(id: PanelId) {
  openPanelInArea(sidebarArea, id);
}
