import { areaGroup } from './area-group';
import { areaOfGroup } from './area-of-group';
import type { DockGroup } from './core';
import { panelArea } from './edge-areas';
import { floatGeometry } from './float-geometry';
import { groupPosition } from './group-position';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/**
 * Float a whole group from ANY area (main grid, either edge group, or
 * an existing floating group — the last is a no-op). Dockview's
 * addFloatingGroup silently early-returns for edge groups, so the
 * area's panels first move into a fresh main-grid group, which then
 * floats; the emptied area collapses + hides (intent cleared, like
 * its close button but without closing tabs).
 */
export function floatGroup(group: DockGroup) {
  if (!api || group.panels.length === 0) return;
  const location = group.api.location.type;
  if (location === 'floating') return;
  const geometry = floatGeometry(group);
  if (location !== 'edge') {
    api.addFloatingGroup(group, geometry);
  } else {
    const area = areaOfGroup(group) ?? panelArea;
    const position = groupPosition(group);
    const activeId = group.activePanel?.id;
    area.wantedOpen = false;
    const target = api.addGroup();
    for (const panel of [...group.panels]) {
      panel.api.moveTo({ group: target, skipSetActive: true });
    }
    api.addFloatingGroup(target, geometry);
    if (activeId) api.getPanel(activeId)?.api.setActive();
    const current = areaGroup(area);
    if (current && position) {
      current.api.collapse();
      api.setEdgeGroupVisible(position, false);
    }
  }
  syncStore();
  saveLayout();
}
