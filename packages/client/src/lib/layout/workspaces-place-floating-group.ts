import type { WindowRect } from '@/lib/window-manager/window-types';
import type { DockGroup } from './core';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function placeFloatingGroup(group: DockGroup, rect: WindowRect) {
  const panel = group.activePanel ?? group.panels[0];
  if (!api || !panel) return;
  api.addFloatingGroup(group, rect);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: rect },
  });
}
