import { isTerminalPanelId } from '@dockflow/lib/terminal-sessions/is-terminal-panel-id';
import type { PanelId } from '@/lib/layout/panel-registry';
import { panelTitle } from '@/lib/layout/panel-title';
import { addPanel } from './add-panel';
import { areaOfGroup } from './area-of-group';
import { areaState } from './area-state';
import { openPanel } from './open-panel';
import { withinGroup } from './panels-within-group';
import { revealArea } from './reveal-area';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Open (or move) a panel as a tab in a specific Dockview group.
 * An explicit group target in a collapsed/hidden edge area reopens
 * that area first, so the tab is never landed invisibly. */
export function openPanelInGroup(id: PanelId, group: { id: string }) {
  if (!api) return;
  const target = api.groups.find((entry) => entry.id === group.id);
  if (!target) {
    openPanel(id);
    return;
  }
  const targetArea = areaOfGroup(target);
  if (targetArea && areaState(targetArea) !== 'open') revealArea(targetArea);
  const existing = api.getPanel(id);
  if (existing) {
    if (!isTerminalPanelId(id)) existing.api.setTitle(panelTitle(id));
    if (existing.group.id !== target.id) {
      existing.api.moveTo({ group: target });
    }
    existing.api.setActive();
    syncStore();
    return;
  }
  addPanel(id, withinGroup(target));
  api.getPanel(id)?.api.setActive();
  syncStore();
}
