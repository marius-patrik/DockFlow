/**
 * Desktop window manager: window list, tiling, focus policy/history, window modes, float/snap/stacking. Split from layout.ts.
 */

import { useSyncExternalStore } from 'react';
import { getSettingsValues, subscribeSettings, updateSettingsValues } from '@/lib/settings';
import { applyStackingOp } from '@/lib/window-manager/apply-stacking-op';
import { clampAutoRaiseDelayMs } from '@/lib/window-manager/clamp-auto-raise-delay-ms';
import { clampWindowRect } from '@/lib/window-manager/clamp-window-rect';
import { computeTilingRects } from '@/lib/window-manager/compute-tiling-rects';
import { cycleWindowFocusMode } from '@/lib/window-manager/cycle-window-focus-mode';
import { decideHoverFocus } from '@/lib/window-manager/decide-hover-focus';
import { directionalNeighbor } from '@/lib/window-manager/directional-neighbor';
import type { WindowFocusMode } from '@/lib/window-manager/focus-policy';
import { interpretWindowModeKey } from '@/lib/window-manager/interpret-window-mode-key';
import { isWindowFocusMode } from '@/lib/window-manager/is-window-focus-mode';
import { moveWindowRect } from '@/lib/window-manager/move-window-rect';
import { nextWindowModeState } from '@/lib/window-manager/next-window-mode-state';
import { normalizeStackingOrder } from '@/lib/window-manager/normalize-stacking-order';
import { pruneFocusHistory } from '@/lib/window-manager/prune-focus-history';
import { resizeWindowRect } from '@/lib/window-manager/resize-window-rect';
import { snapRect } from '@/lib/window-manager/snap-rect';
import type { StackingOp } from '@/lib/window-manager/stacking-order';
import { stackingPosition } from '@/lib/window-manager/stacking-position';
import { stackingZIndex } from '@/lib/window-manager/stacking-z-index';
import { stepFocusHistory } from '@/lib/window-manager/step-focus-history';
import { tilingLayoutToApply } from '@/lib/window-manager/tiling-setting';
import { tilingSplitTree } from '@/lib/window-manager/tiling-split-tree';
import type { WindowModeKind, WindowModeState } from '@/lib/window-manager/window-mode';
import {
  type Direction,
  type SnapZone,
  TILING_LAYOUTS,
  type TilingLayoutId,
  type WindowMode,
  type WindowRect,
} from '@/lib/window-manager/window-types';
import { useAppStore } from '@/store/app-store';
import {
  api,
  type DockGroup,
  focusHistory,
  setFocusHistory,
  setNavigatingFocusHistory,
  setStrictClearedPanelId,
  setStrictFocusCleared,
  setWindowsMeta,
  strictFocusCleared,
  windowsMeta,
} from './core';
import { activatePanelById, floatGeometry, floatGroup } from './panels';
import { saveLayout, schedulePersist, syncStore } from './sync';

// --- desktop window manager -------------------------------------------------
// Tiled and floating windows are peers (.agents/notes/plans/desktop-tiling.md):
// a window is a Dockview group; mode is grid (tiled), floating, edge
// area, or minimized. Pure geometry lives in packages/client/src/lib/window-manager/.

export interface WindowInfo {
  groupId: string;
  panelIds: string[];
  activePanelId: string | null;
  mode: WindowMode;
  rect: WindowRect | null;
  alwaysOnTop: boolean;
  sticky: boolean;
  scratchpad: boolean;
  /** Floating stacking position (1 = bottom); null when not floating. */
  stacking: { position: number; count: number } | null;
}

function mainCardRect(): WindowRect {
  const card = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  return card
    ? { x: card.left, y: card.top, width: card.width, height: card.height }
    : { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
}

export function viewportRect(): WindowRect {
  return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
}

export function groupRect(group: DockGroup): WindowRect | null {
  const box = group.api.boundingBox;
  if (!box) return null;
  const card = mainCardRect();
  return { x: card.x + box.left, y: card.y + box.top, width: box.width, height: box.height };
}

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

export function windowGap(): number {
  const value = getSettingsValues()['general.windowGap'];
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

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

export function cycleTilingLayout(): TilingLayoutId {
  const index = TILING_LAYOUTS.findIndex((entry) => entry.id === windowsMeta.tilingLayout);
  const next = TILING_LAYOUTS[(index + 1) % TILING_LAYOUTS.length]?.id ?? windowsMeta.tilingLayout;
  applyTilingLayout(next);
  return next;
}

export function equalizeSplits(): boolean {
  return applyTilingLayout(windowsMeta.tilingLayout);
}

// Editing general.tilingLayout in Settings re-tiles immediately;
// applyTilingLayout writes the setting back when a command changes
// it. tilingLayoutToApply guards startup (restored layout wins) and
// the write-back loop.
let lastTilingSetting: unknown = getSettingsValues()['general.tilingLayout'];
subscribeSettings(() => {
  const next = getSettingsValues()['general.tilingLayout'];
  const toApply = tilingLayoutToApply(lastTilingSetting, next, windowsMeta.tilingLayout);
  lastTilingSetting = next;
  if (toApply) applyTilingLayout(toApply);
});

function activeWindowIndex(windows: WindowInfo[]): number {
  const activeId = api?.activePanel?.id;
  const index = windows.findIndex((entry) => entry.panelIds.includes(activeId ?? ''));
  return Math.max(index, 0);
}

// --- Focus policy + history (slice 9) -----------------------------------
let hoverFocusInstalled = false;
let autoRaiseTimer: ReturnType<typeof setTimeout> | null = null;
let lastHoveredPanelId: string | null = null;
export function windowFocusMode(): WindowFocusMode {
  const value = getSettingsValues()['general.windowFocusMode'];
  return isWindowFocusMode(value) ? value : 'click';
}

export function setWindowFocusMode(mode: WindowFocusMode): WindowFocusMode {
  updateSettingsValues({ 'general.windowFocusMode': mode });
  if (mode !== 'strict') setStrictFocusCleared(false);
  return mode;
}

export function cycleWindowFocusModeSetting(): WindowFocusMode {
  return setWindowFocusMode(cycleWindowFocusMode(windowFocusMode()));
}

/** Back/forward through focus history (skips closed panels). */
export function navigateFocusHistory(delta: -1 | 1): boolean {
  if (!api) return false;
  setFocusHistory(pruneFocusHistory(focusHistory, (id) => Boolean(api?.getPanel(id))));
  const stepped = stepFocusHistory(focusHistory, delta, (id) => Boolean(api?.getPanel(id)));
  if (!stepped.panelId) return false;
  setFocusHistory(stepped.history);
  setStrictFocusCleared(false);
  setNavigatingFocusHistory(true);
  try {
    activatePanelById(stepped.panelId);
    raiseFloatingWindow(stepped.panelId);
  } finally {
    setNavigatingFocusHistory(false);
  }
  return true;
}

function hoveredWindowPanelId(x: number, y: number): string | null {
  const candidates = listWindows().filter(
    (entry) =>
      entry.mode !== 'minimized' &&
      entry.rect &&
      x >= entry.rect.x &&
      x < entry.rect.x + entry.rect.width &&
      y >= entry.rect.y &&
      y < entry.rect.y + entry.rect.height,
  );
  // Floating peers sit above tiled: prefer floating, then smallest area.
  candidates.sort((a, b) => {
    const rank = (entry: (typeof candidates)[number]) => (entry.mode === 'floating' ? 0 : 1);
    const area = (entry: (typeof candidates)[number]) =>
      entry.rect ? entry.rect.width * entry.rect.height : Number.MAX_SAFE_INTEGER;
    return rank(a) - rank(b) || area(a) - area(b);
  });
  return candidates[0]?.activePanelId ?? null;
}

export function installHoverFocus() {
  if (hoverFocusInstalled || typeof document === 'undefined') return;
  hoverFocusInstalled = true;
  document.addEventListener(
    'pointermove',
    (event) => {
      const mode = windowFocusMode();
      if (mode === 'click') return;
      const hovered = hoveredWindowPanelId(event.clientX, event.clientY);
      if (hovered === lastHoveredPanelId && hovered !== null) return;
      lastHoveredPanelId = hovered;
      if (autoRaiseTimer) clearTimeout(autoRaiseTimer);
      const decision = decideHoverFocus({
        mode,
        hoveredPanelId: hovered,
        activePanelId: strictFocusCleared ? null : (api?.activePanel?.id ?? null),
        dragging: event.buttons !== 0,
      });
      if (decision.action === 'focus') {
        setStrictFocusCleared(false);
        activatePanelById(decision.panelId);
        const delay = clampAutoRaiseDelayMs(getSettingsValues()['general.windowAutoRaiseDelayMs']);
        autoRaiseTimer = setTimeout(() => {
          if (lastHoveredPanelId === decision.panelId) raiseFloatingWindow(decision.panelId);
        }, delay);
      } else if (decision.action === 'clear') {
        setStrictFocusCleared(true);
        setStrictClearedPanelId(api?.activePanel?.id ?? null);
        useAppStore.getState().setActivePanelId(null);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
    },
    { passive: true },
  );
}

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

/** Grow/shrink the active window: tiled split, or floating rect. */
export function resizeActiveWindow(direction: Direction, step = 48): boolean {
  const panel = api?.activePanel;
  if (!api || !panel) return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  if (panel.api.location.type === 'floating') {
    const next = resizeWindowRect(rect, direction, step, viewportRect());
    api.addFloatingGroup(panel, next);
    setWindowsMeta({
      ...windowsMeta,
      floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: next },
    });
    applyStackingOrder();
  } else {
    const horizontal = direction === 'left' || direction === 'right';
    const sign = direction === 'right' || direction === 'down' ? 1 : -1;
    panel.group.api.setSize(
      horizontal
        ? { width: Math.max(160, rect.width + sign * step) }
        : { height: Math.max(120, rect.height + sign * step) },
    );
  }
  syncStore();
  schedulePersist();
  return true;
}

/** Move the active floating window by keyboard (clamped on-screen). */
export function moveActiveWindow(direction: Direction, step = 48): boolean {
  const panel = api?.activePanel;
  if (!api || !panel || panel.api.location.type !== 'floating') return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  const next = moveWindowRect(rect, direction, step, viewportRect());
  api.addFloatingGroup(panel, next);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: next },
  });
  applyStackingOrder();
  syncStore();
  schedulePersist();
  return true;
}

/**
 * Modal move/resize mode (slice 10): arrows/hjkl nudge repeatedly,
 * Shift = coarse, Tab switches kind, Enter/Escape exits. Move on a
 * tiled window swaps with the neighbour; on floating it translates.
 * The mode owns the keyboard (capture) until it exits; entering the
 * same kind again toggles off. State is transient, never persisted.
 */
let windowModeState: WindowModeState | null = null;
const windowModeListeners = new Set<() => void>();

function setWindowModeState(next: WindowModeState | null) {
  if (windowModeState === next) return;
  windowModeState = next;
  if (next) window.addEventListener('keydown', onWindowModeKeydown, true);
  else window.removeEventListener('keydown', onWindowModeKeydown, true);
  for (const listener of windowModeListeners) listener();
}

export function getWindowModeState(): WindowModeState | null {
  return windowModeState;
}

export function useWindowModeState(): WindowModeState | null {
  return useSyncExternalStore(
    (listener) => {
      windowModeListeners.add(listener);
      return () => windowModeListeners.delete(listener);
    },
    getWindowModeState,
    getWindowModeState,
  );
}

export function exitWindowMode() {
  setWindowModeState(null);
}

/** Enter (or toggle/switch) move/resize mode for the active window. */
export function toggleWindowMode(kind: WindowModeKind): boolean {
  const panelId = api?.activePanel?.id;
  if (!panelId) return false;
  setWindowModeState(nextWindowModeState(windowModeState, kind, panelId));
  return windowModeState !== null;
}

function onWindowModeKeydown(event: KeyboardEvent) {
  const state = windowModeState;
  if (!state) return;
  const result = interpretWindowModeKey(state, event.key, event.shiftKey);
  if (result.action === 'pass') return;
  event.preventDefault();
  event.stopPropagation();
  if (result.action === 'exit') {
    exitWindowMode();
    return;
  }
  if (result.action === 'switch-kind') {
    setWindowModeState({ kind: result.kind, panelId: state.panelId });
    return;
  }
  if (result.action !== 'nudge') return;
  // Mode follows its window even if focus drifted; gone = exit.
  if (!api?.getPanel(state.panelId)) {
    exitWindowMode();
    return;
  }
  if (api.activePanel?.id !== state.panelId) activatePanelById(state.panelId);
  if (state.kind === 'resize') {
    resizeActiveWindow(result.direction, result.step);
  } else if (api.activePanel?.api.location.type === 'floating') {
    moveActiveWindow(result.direction, result.step);
  } else {
    swapWindowDirection(result.direction);
  }
}

/** Swap two windows' panels (drag tiled header onto another window). */
export function swapWindowsByPanelId(sourcePanelId: string, targetPanelId: string): boolean {
  if (!api || sourcePanelId === targetPanelId) return false;
  const source = api.getPanel(sourcePanelId)?.group;
  const target = api.getPanel(targetPanelId)?.group;
  if (!source || !target || source === target) return false;
  const sourcePanels = [...source.panels];
  const targetPanels = [...target.panels];
  for (const panel of sourcePanels) panel.api.moveTo({ group: target, skipSetActive: true });
  for (const panel of targetPanels) panel.api.moveTo({ group: source, skipSetActive: true });
  api.getPanel(sourcePanelId)?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}

export function rememberFloatGeometry(panelId: string) {
  const panel = api?.getPanel(panelId);
  if (panel?.api.location.type !== 'floating') return;
  const rect = groupRect(panel.group);
  if (rect) {
    setWindowsMeta({
      ...windowsMeta,
      floatGeometry: { ...windowsMeta.floatGeometry, [panelId]: rect },
    });
  }
}

/** Tile ⇄ float toggle preserving the other mode's geometry. */
export function toggleFloatPanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  if (panel.api.location.type === 'floating') {
    rememberFloatGeometry(id);
    const target =
      api.groups.find(
        (group) => group.api.location.type === 'grid' && group.id !== panel.group.id,
      ) ?? api.addGroup();
    panel.api.moveTo({ group: target });
    panel.api.setActive();
  } else {
    const remembered = windowsMeta.floatGeometry[id];
    const geometry = remembered
      ? clampWindowRect(remembered, viewportRect())
      : floatGeometry(panel.group);
    if (panel.api.location.type === 'edge') {
      floatGroup(panel.group);
      const floated = api.getPanel(id);
      if (floated && remembered) {
        api.addFloatingGroup(floated, {
          x: geometry.x,
          y: geometry.y,
          width: geometry.width,
          height: geometry.height,
        });
      }
    } else {
      api.addFloatingGroup(panel, {
        x: geometry.x,
        y: geometry.y,
        width: geometry.width,
        height: geometry.height,
      });
    }
    panel.api.setActive();
    applyStackingOrder();
  }
  syncStore();
  saveLayout();
  return true;
}

export function toggleFloatActivePanel(): boolean {
  const id = api?.activePanel?.id;
  return id ? toggleFloatPanelById(id) : false;
}

/** Snap a window to a zone; tiled windows float first (peers). */
export function snapPanelById(id: string, zone: SnapZone): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const rect = snapRect(zone, viewportRect(), windowGap());
  if (panel.api.location.type === 'edge') floatGroup(panel.group);
  api.addFloatingGroup(panel, rect);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [id]: rect },
  });
  panel.api.setActive();
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

export function snapActivePanel(zone: SnapZone): boolean {
  const id = api?.activePanel?.id;
  return id ? snapPanelById(id, zone) : false;
}

/** Picture-in-picture: small floating window, bottom-right, on top. */
export function pictureInPicturePanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const area = viewportRect();
  const width = Math.min(420, Math.round(area.width * 0.32));
  const height = Math.round((width * 9) / 16) + 36;
  const rect = {
    x: area.x + area.width - width - 16,
    y: area.y + area.height - height - 16,
    width,
    height,
  };
  if (panel.api.location.type === 'edge') floatGroup(panel.group);
  api.addFloatingGroup(panel, rect);
  if (!windowsMeta.alwaysOnTop.includes(id)) {
    setWindowsMeta({ ...windowsMeta, alwaysOnTop: [...windowsMeta.alwaysOnTop, id] });
  }
  panel.api.setActive();
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

export function floatingElements(): HTMLElement[] {
  return [
    ...document.querySelectorAll<HTMLElement>('.dv-floating-overlay-host .dv-resize-container'),
  ];
}

/** Stacking key for a floating window: its first panel id (stable across tab switches). */
function floatingWindowKeys(): string[] {
  return (api?.groups ?? [])
    .filter((group) => group.api.location.type === 'floating' && group.panels.length > 0)
    .map((group) => group.panels[0]?.id ?? '');
}

function stackingKeyForPanel(panelId: string): string | null {
  const panel = api?.getPanel(panelId);
  if (!panel || panel.api.location.type !== 'floating') return null;
  return panel.group.panels[0]?.id ?? null;
}

/**
 * Apply the persisted stacking order (slice 11) to floating window
 * elements: normal windows bottom -> top, always-on-top band above.
 * Reconciles stale/new keys into the meta without saving (the next
 * layout save persists it).
 */
export function applyStackingOrder() {
  if (!api) return;
  const floating = api.groups.filter(
    (group) => group.api.location.type === 'floating' && group.panels.length > 0,
  );
  const order = normalizeStackingOrder(
    windowsMeta.stackingOrder,
    floating.map((group) => group.panels[0]?.id ?? ''),
  );
  if (order.join('\n') !== windowsMeta.stackingOrder.join('\n')) {
    setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  }
  const onTopKeys = new Set(
    floating
      .filter((group) => group.panels.some((panel) => windowsMeta.alwaysOnTop.includes(panel.id)))
      .map((group) => group.panels[0]?.id ?? ''),
  );
  const elements = floatingElements();
  floating.forEach((group, index) => {
    const element = elements[index];
    if (!element) return;
    const key = group.panels[0]?.id ?? '';
    element.dataset.alwaysOnTop = onTopKeys.has(key) ? 'true' : 'false';
    element.style.zIndex = String(stackingZIndex(order, key, onTopKeys));
  });
}

/** Raise a floating window to the front of its band (activation). */
export function raiseFloatingWindow(panelId: string) {
  const key = stackingKeyForPanel(panelId);
  if (!key) return;
  const order = applyStackingOp(
    normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
    key,
    'front',
  );
  setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  applyStackingOrder();
}

/**
 * Explicit stacking operation on a floating window (slice 11):
 * raise/lower swap with the neighbour, front/back move to the ends.
 * Tiled/edge windows are peers in-flow and report false.
 */
export function stackWindowById(id: string, op: StackingOp): boolean {
  const key = stackingKeyForPanel(id);
  if (!key) return false;
  const order = applyStackingOp(
    normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
    key,
    op,
  );
  setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  applyStackingOrder();
  saveLayout();
  return true;
}

export function toggleAlwaysOnTopById(id: string): boolean {
  const onTop = windowsMeta.alwaysOnTop.includes(id);
  setWindowsMeta({
    ...windowsMeta,
    alwaysOnTop: onTop
      ? windowsMeta.alwaysOnTop.filter((entry) => entry !== id)
      : [...windowsMeta.alwaysOnTop, id],
  });
  applyStackingOrder();
  saveLayout();
  return !onTop;
}
