import { directionalNeighbor } from '@/lib/window-manager/directional-neighbor';
import type { Direction } from '@/lib/window-manager/window-types';
import { listWindows } from './list-windows';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';
import { activeWindowIndex } from './windows-active-window-index';

/** Swap the active window's panels with its directional neighbour's. */
export function swapWindowDirection(direction: Direction): boolean {
  if (!api) return false;
  const windows = listWindows().filter((entry) => entry.mode !== 'minimized');
  const from = activeWindowIndex(windows);
  const targetIndex = directionalNeighbor(
    windows.map((entry) => entry.rect),
    from,
    direction,
  );
  if (targetIndex < 0) return false;
  const source = api.groups.find((group) => group.id === (windows[from]?.groupId ?? ''));
  const target = api.groups.find((group) => group.id === (windows[targetIndex]?.groupId ?? ''));
  if (!source || !target || source === target) return false;
  const sourcePanels = [...source.panels];
  const targetPanels = [...target.panels];
  const activeId = api.activePanel?.id;
  for (const panel of sourcePanels) panel.api.moveTo({ group: target, skipSetActive: true });
  for (const panel of targetPanels) panel.api.moveTo({ group: source, skipSetActive: true });
  if (activeId) api.getPanel(activeId)?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}
