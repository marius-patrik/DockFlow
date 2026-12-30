import { applySecondaryEnabledSettings } from './apply-secondary-enabled-settings';
import type { EdgeArea } from './edge-areas';
import { ensureAreaGroup } from './ensure-area-group';
import { isSecondaryAreaEnabled } from './is-secondary-area-enabled';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Toggle an edge area at its configured location. */
export function toggleArea(area: EdgeArea) {
  if (!api) return;
  if (!isSecondaryAreaEnabled(area.id)) {
    applySecondaryEnabledSettings();
    return;
  }
  const location = area.storeLocation();
  const group = ensureAreaGroup(area, location);
  if (!group) return;
  const open = api.isEdgeGroupVisible(location) && !group.api.isCollapsed();
  area.wantedOpen = !open;
  if (open) {
    if (group.api.isMaximized()) group.api.exitMaximized();
    api.setEdgeGroupVisible(location, false);
  } else {
    api.setEdgeGroupVisible(location, true);
    group.api.expand();
    // Focus its tab like VS Code's panel toggle; empty stays unfocused.
    const panel = group.activePanel ?? group.panels[0];
    panel?.api.setActive();
  }
  syncStore();
  saveLayout();
}
