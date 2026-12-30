import { directionalNeighbor } from '@/lib/window-manager/directional-neighbor';
import type { Direction } from '@/lib/window-manager/window-types';
import { activatePanelById } from './activate-panel-by-id';
import { listWindows } from './list-windows';
import { raiseFloatingWindow } from './raise-floating-window';
import { api } from './set-api';
import { activeWindowIndex } from './windows-active-window-index';

/** Directional focus across tiled, floating and edge windows alike. */
export function focusWindowDirection(direction: Direction): boolean {
  if (!api) return false;
  const windows = listWindows().filter((entry) => entry.mode !== 'minimized');
  const from = activeWindowIndex(windows);
  const target = directionalNeighbor(
    windows.map((entry) => entry.rect),
    from,
    direction,
  );
  const panelId = target >= 0 ? (windows[target]?.activePanelId ?? '') : null;
  if (!panelId) return false;
  activatePanelById(panelId);
  raiseFloatingWindow(panelId);
  return true;
}
