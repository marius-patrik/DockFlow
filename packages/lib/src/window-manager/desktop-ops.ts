import type { WindowRect } from './window-types';
import type { WorkspaceSlot } from './workspace-model';

/**
 * Desktop operations (slice 5): sticky windows (follow across
 * workspaces), show-desktop (minimize-all / restore), workspace
 * duplication and floating-grid arrangement — pure functions; runtime
 * wiring lives in packages/client/src/lib/layout.ts.
 */

/** Toggle an id in a sticky list; returns the new list (deduped). */
export function toggleStickyPanel(sticky: string[], panelId: string): string[] {
  const unique = [...new Set(sticky)];
  return unique.includes(panelId) ? unique.filter((id) => id !== panelId) : [...unique, panelId];
}

/**
 * Sticky panels to carry into the target workspace: those sticky and
 * currently open (visible or minimized) here. They reopen there; the
 * source workspace's saved blob still holds them, so returning
 * restores them too — a sticky window is on every workspace.
 */
export function stickyPanelsToCarry(sticky: string[], openPanelIds: string[]): string[] {
  const open = new Set(openPanelIds);
  return [...new Set(sticky)].filter((id) => open.has(id));
}

export interface ShowDesktopPlan {
  /** Panels to minimize now (empty when restoring). */
  minimize: string[];
  /** Panels to restore now (empty when minimizing). */
  restore: string[];
  /** Restore list to persist after this toggle. */
  nextRestoreList: string[];
}

/**
 * Show-desktop toggle plan. First press: minimize every visible
 * window panel, remember exactly those. Second press: restore the
 * remembered ones still minimized (panels closed meanwhile drop out),
 * clear the list. If nothing is visible but a restore list exists,
 * restore; if neither, no-op.
 */
export function showDesktopPlan(
  visiblePanelIds: string[],
  minimizedPanelIds: string[],
  restoreList: string[],
): ShowDesktopPlan {
  const minimized = new Set(minimizedPanelIds);
  const restorable = [...new Set(restoreList)].filter((id) => minimized.has(id));
  if (visiblePanelIds.length === 0 && restorable.length > 0) {
    return { minimize: [], restore: restorable, nextRestoreList: [] };
  }
  const minimize = [...new Set(visiblePanelIds)].filter((id) => !minimized.has(id));
  return { minimize, restore: [], nextRestoreList: minimize };
}

/** Name for a duplicated workspace: "2 copy", "2 copy 2", … unused. */
export function duplicateWorkspaceName(workspaces: WorkspaceSlot[], source: WorkspaceSlot): string {
  const names = new Set(workspaces.map((slot) => slot.name));
  const base = `${source.name} copy`;
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Insert a copy of `source` (new id/name, same blob+layout) after it. */
export function duplicateWorkspaceSlot(
  workspaces: WorkspaceSlot[],
  sourceId: string,
  newId: string,
  blob: unknown,
): WorkspaceSlot[] | null {
  const index = workspaces.findIndex((slot) => slot.id === sourceId);
  if (index < 0 || workspaces.some((slot) => slot.id === newId)) return null;
  const source = workspaces[index];
  if (!source) return null;
  const copy: WorkspaceSlot = {
    id: newId,
    name: duplicateWorkspaceName(workspaces, source),
    blob,
    pendingPanels: [],
    tilingLayout: source.tilingLayout,
  };
  return [...workspaces.slice(0, index + 1), copy, ...workspaces.slice(index + 1)];
}

/**
 * Grid rects for arranging floating windows: near-square grid filling
 * the area with `gap` between cells (and at the edges). Floating
 * peers get tiled geometry without joining the grid.
 */
export function floatingGridRects(count: number, area: WindowRect, gap = 8): WindowRect[] {
  if (count <= 0) return [];
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const cellWidth = (area.width - gap * (cols + 1)) / cols;
  const cellHeight = (area.height - gap * (rows + 1)) / rows;
  return Array.from({ length: count }, (_, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    return {
      x: Math.round(area.x + gap + col * (cellWidth + gap)),
      y: Math.round(area.y + gap + row * (cellHeight + gap)),
      width: Math.max(160, Math.round(cellWidth)),
      height: Math.max(120, Math.round(cellHeight)),
    };
  });
}
