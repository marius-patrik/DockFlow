import { normalizeStackingOrder } from '@/lib/window-manager/normalize-stacking-order';
import { stackingPosition } from '@/lib/window-manager/stacking-position';
import type { WindowMode } from '@/lib/window-manager/window-types';
import type { DockGroup } from './core';
import { groupRect } from './group-rect';
import { api } from './set-api';
import { windowsMeta } from './set-windows-meta';
import type { WindowInfo } from './windows';
import { floatingWindowKeys } from './windows-floating-window-keys';

function groupMode(group: DockGroup): WindowMode {
  const type = group.api.location.type;
  return type === 'floating' ? 'floating' : type === 'edge' ? 'edge' : 'tiled';
}

export function listWindows(): WindowInfo[] {
  if (!api) return [];
  const windows = api.groups
    .filter((group) => group.panels.length > 0)
    .map((group) => ({
      groupId: group.id,
      panelIds: group.panels.map((panel) => panel.id),
      activePanelId: group.activePanel?.id ?? null,
      mode: groupMode(group),
      rect: groupRect(group),
      alwaysOnTop: group.panels.some((panel) => windowsMeta.alwaysOnTop.includes(panel.id)),
      sticky: group.panels.some((panel) => windowsMeta.sticky.includes(panel.id)),
      scratchpad: group.panels.some((panel) =>
        windowsMeta.scratchpad.some((entry) => entry.panelId === panel.id),
      ),
      stacking:
        groupMode(group) === 'floating'
          ? stackingPosition(
              normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
              group.panels[0]?.id ?? '',
            )
          : null,
    }));
  for (const minimized of windowsMeta.minimized) {
    if (!windows.some((entry) => entry.panelIds.includes(minimized.panelId))) {
      windows.push({
        groupId: `minimized:${minimized.panelId}`,
        panelIds: [minimized.panelId],
        activePanelId: minimized.panelId,
        mode: 'minimized',
        rect: minimized.rect,
        alwaysOnTop: windowsMeta.alwaysOnTop.includes(minimized.panelId),
        sticky: windowsMeta.sticky.includes(minimized.panelId),
        scratchpad: windowsMeta.scratchpad.some((entry) => entry.panelId === minimized.panelId),
        stacking: null,
      });
    }
  }
  for (const entry of windowsMeta.scratchpad) {
    if (!windows.some((item) => item.panelIds.includes(entry.panelId))) {
      windows.push({
        groupId: `scratchpad:${entry.panelId}`,
        panelIds: [entry.panelId],
        activePanelId: entry.panelId,
        mode: 'minimized',
        rect: entry.rect,
        alwaysOnTop: windowsMeta.alwaysOnTop.includes(entry.panelId),
        sticky: windowsMeta.sticky.includes(entry.panelId),
        scratchpad: true,
        stacking: null,
      });
    }
  }
  return windows;
}
