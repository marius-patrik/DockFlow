import { getSettingsValues } from '@/lib/get-settings-values';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { computeTilingRects } from '@/lib/window-manager/compute-tiling-rects';
import { tilingSplitTree } from '@/lib/window-manager/tiling-split-tree';
import type { TilingLayoutId } from '@/lib/window-manager/window-types';
import type { DockGroup } from './core';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { windowGap } from './window-gap';
import { mainCardRect } from './windows-main-card-rect';

function mainStackRatio(): number {
  const value = getSettingsValues()['general.mainStackRatio'];
  return typeof value === 'number' && Number.isFinite(value) ? value / 100 : 0.55;
}

/**
 * Apply a tiling layout to the tiled (grid) windows. Floating and edge
 * windows are peers and stay untouched. With `tileAllPanels`, tab
 * stacks first split into one window per panel.
 */
export function applyTilingLayout(layout: TilingLayoutId, tileAllPanels = false): boolean {
  // Record the choice first (workspace meta + general.tilingLayout
  // setting stay in sync) even when there is nothing to tile yet, so
  // the next tile/palette command uses the chosen layout.
  setWindowsMeta({
    ...windowsMeta,
    tilingLayout: layout,
    workspaces: windowsMeta.workspaces.map((slot) =>
      slot.id === windowsMeta.activeWorkspaceId ? { ...slot, tilingLayout: layout } : slot,
    ),
  });
  if (getSettingsValues()['general.tilingLayout'] !== layout) {
    updateSettingsValues({ 'general.tilingLayout': layout });
  }
  if (!api) return false;
  const gridGroups = api.groups.filter(
    (group) => group.api.location.type === 'grid' && group.panels.length > 0,
  );
  if (gridGroups.length === 0) return false;
  const activeId = api.activePanel?.id;
  const windows: string[][] = tileAllPanels
    ? gridGroups.flatMap((group) => group.panels.map((panel) => [panel.id]))
    : gridGroups.map((group) => group.panels.map((panel) => panel.id));

  if (layout === 'monocle') {
    const target = gridGroups[0]!;
    for (const panelIds of windows.slice(1)) {
      for (const panelId of panelIds) {
        api.getPanel(panelId)?.api.moveTo({ group: target, skipSetActive: true });
      }
    }
  } else {
    const tree = tilingSplitTree(layout, windows.length, mainCardRect());
    const slots: DockGroup[] = [gridGroups[0]!];
    for (const slot of tree.slice(1)) {
      const reference = slots[slot.from ?? 0] ?? slots[0];
      slots.push(api.addGroup({ referenceGroup: reference, direction: slot.direction ?? 'right' }));
    }
    windows.forEach((panelIds, index) => {
      for (const panelId of panelIds) {
        const panel = api?.getPanel(panelId);
        if (panel && panel.group.id !== (slots[index]?.id ?? '')) {
          panel.api.moveTo({ group: slots[index]!, skipSetActive: true });
        }
      }
    });
    const rects = computeTilingRects(
      layout,
      windows.length,
      mainCardRect(),
      windowGap(),
      mainStackRatio(),
    );
    // Size after moves settle; Dockview clamps to available space.
    requestAnimationFrame(() => {
      slots.forEach((slot, index) => {
        const rect = rects[index];
        if (rect) slot.api.setSize({ width: rect.width, height: rect.height });
      });
      syncStore();
      saveLayout();
    });
  }
  const active = activeId ? api.getPanel(activeId) : undefined;
  active?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}
