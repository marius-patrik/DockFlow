import type { PanelId } from '@/lib/layout/panel-registry';
import type { EdgeArea } from './edge-areas';
import { ensureAreaGroup } from './ensure-area-group';
import { isSecondaryAreaEnabled } from './is-secondary-area-enabled';
import { openPanel } from './open-panel';
import { openPanelInGroup } from './open-panel-in-group';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Open (or move) a panel as a tab in an edge area, showing it. */
export function openPanelInArea(area: EdgeArea, id: PanelId) {
  if (!api) return;
  if (!isSecondaryAreaEnabled(area.id)) {
    openPanel(id);
    return;
  }
  const location = area.storeLocation();
  area.wantedOpen = true;
  const group = ensureAreaGroup(area, location);
  if (!group) return;
  api.setEdgeGroupVisible(location, true);
  group.api.expand();
  openPanelInGroup(id, group);
  syncStore();
  saveLayout();
}
