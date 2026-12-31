import { cycleIndex } from '@/lib/window-manager/cycle-index';
import { floatingGroups } from './floating-groups';
import { raiseFloatingWindow } from './raise-floating-window';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Cycle focus through floating windows (alt-tab for floaters). */
export function cycleFloatingWindow(delta: -1 | 1): boolean {
  const groups = floatingGroups();
  if (groups.length === 0) return false;
  const activeGroupId = api?.activePanel?.group.id;
  const current = groups.findIndex((group) => group.id === activeGroupId);
  const target = groups[cycleIndex(groups.length, current, delta)];
  const panel = target?.activePanel ?? target?.panels[0];
  if (!panel) return false;
  panel.api.setActive();
  raiseFloatingWindow(panel.id);
  syncStore();
  return true;
}
