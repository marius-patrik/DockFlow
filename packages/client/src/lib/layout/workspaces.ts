/**
 * Workspaces, minimize/restore, scratchpad, window rules, layout presets, display zones. Split from layout.ts.
 */

import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { DOCUMENT_APP_MODE_KEY } from '@dockflow/plugin-document/functions/document';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { PANEL_IDS, type PanelId, pathFromPanelId } from '@/lib/layout/panel-registry';
import { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
import { resolveMotionPreference } from '@/lib/motion-preference/resolve-motion-preference';
import type { DisplayZoneLayoutId } from '@/lib/window-manager/display-zones';
import {
  matchWindowRule,
  moveWindowRule,
  replaceWindowRule,
  upsertWindowRule,
  type WindowRule,
} from '@/lib/window-manager/window-rules';
import type { WindowRect } from '@/lib/window-manager/window-types';
import { animateWindowMinimize } from '@/lib/window-minimize/animate-window-minimize';
import { resolveWindowMinimizeEffect } from '@/lib/window-minimize/resolve-window-minimize-effect';
import type { LayoutBlob } from '@/store/app-store';
import { getSettingsValues } from '../get-settings-values';
import { adjacentDisplayZoneIndex } from '../window-manager/adjacent-display-zone-index';
import { adjacentWorkspaceId } from '../window-manager/adjacent-workspace-id';
import { canDeleteWorkspace } from '../window-manager/can-delete-workspace';
import { cascadeRects } from '../window-manager/cascade-rects';
import { centreRect } from '../window-manager/centre-rect';
import { clampWindowRect } from '../window-manager/clamp-window-rect';
import { cycleDisplayZoneLayout } from '../window-manager/cycle-display-zone-layout';
import { cycleIndex } from '../window-manager/cycle-index';
import { displayZoneIndexForRect } from '../window-manager/display-zone-index-for-rect';
import { displayZoneRects } from '../window-manager/display-zone-rects';
import { duplicateWorkspaceSlot } from '../window-manager/duplicate-workspace-slot';
import { floatingGridRects } from '../window-manager/floating-grid-rects';
import { moveRectToDisplayZone } from '../window-manager/move-rect-to-display-zone';
import { moveWorkspaceSlot } from '../window-manager/move-workspace-slot';
import { nextPresetName } from '../window-manager/next-preset-name';
import { nextWorkspace } from '../window-manager/next-workspace';
import { removeFromScratchpad } from '../window-manager/remove-from-scratchpad';
import { removeLayoutPreset } from '../window-manager/remove-layout-preset';
import { renameLayoutPreset } from '../window-manager/rename-layout-preset';
import { renameWorkspaceSlot } from '../window-manager/rename-workspace-slot';
import { scratchpadRect } from '../window-manager/scratchpad-rect';
import { scratchpadTogglePlan } from '../window-manager/scratchpad-toggle-plan';
import { sendToScratchpad } from '../window-manager/send-to-scratchpad';
import { setScratchpadShown } from '../window-manager/set-scratchpad-shown';
import { showDesktopPlan } from '../window-manager/show-desktop-plan';
import { stickyPanelsToCarry } from '../window-manager/sticky-panels-to-carry';
import { toggleStickyPanel } from '../window-manager/toggle-sticky-panel';
import { upsertLayoutPreset } from '../window-manager/upsert-layout-preset';
import { applyStackingOrder } from './apply-stacking-order';
import { isValidBlob, loadLayout, resetLayout } from './blob';
import type { DockGroup } from './core';
import { currentBlob } from './current-blob';
import { floatingElements } from './floating-elements';
import { groupRect } from './group-rect';
import { listWindows } from './list-windows';
import { floatGroup, openFileInEditor, openPanel } from './panels';
import { raiseFloatingWindow } from './raise-floating-window';
import { rememberFloatGeometry } from './remember-float-geometry';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setPreservingWindowsMeta } from './set-preserving-windows-meta';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { snapPanelById } from './snap-panel-by-id';
import { syncStore } from './sync-store';
import { toggleAlwaysOnTopById } from './toggle-always-on-top-by-id';
import { toggleFloatPanelById } from './toggle-float-panel-by-id';
import { viewportRect } from './viewport-rect';
import { windowGap } from './window-gap';

/** Running minimize/restore animations, by panel id (cancel on reverse). */
export const windowMinimizeAnimations = new Map<string, Animation>();

/** Minimize motion choice from settings; reduced motion always wins. */
function windowMinimizeMotion() {
  const values = getSettingsValues();
  const osReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    effect: resolveWindowMinimizeEffect(values['appearance.windowMinimizeEffect']),
    intoIcon: values['general.pinnedDockMinimizeIntoIcon'] !== false,
    motionAllowed: motionAllowsAnimation(
      resolveMotionPreference(values['appearance.motion'], osReduced),
    ),
  };
}

function floatingElementForPanel(id: string): HTMLElement | undefined {
  const floating = (api?.groups ?? []).filter((group) => group.api.location.type === 'floating');
  const index = floating.findIndex((group) => group.panels.some((entry) => entry.id === id));
  return floatingElements()[index];
}

/**
 * Minimize: float (if tiled), play the minimize effect into the
 * pinned icon, then hide; restore returns mode+geometry with the
 * effect in reverse. State changes immediately; only the element
 * hide/show waits for the animation (.agents/requirements/styling-minimize-effect.md).
 */
export function minimizePanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const mode = panel.api.location.type === 'floating' ? 'floating' : 'tiled';
  const rect = groupRect(panel.group);
  if (mode === 'tiled') toggleFloatPanelById(id);
  rememberFloatGeometry(id);
  const element = floatingElementForPanel(id);
  setWindowsMeta({
    ...windowsMeta,
    minimized: [
      ...windowsMeta.minimized.filter((entry) => entry.panelId !== id),
      { panelId: id, mode, rect },
    ],
  });
  syncStore();
  saveLayout();
  windowMinimizeAnimations.get(id)?.cancel();
  windowMinimizeAnimations.delete(id);
  if (!element) return true;
  const animation = animateWindowMinimize({
    element,
    panelId: id,
    direction: 'minimize',
    ...windowMinimizeMotion(),
    onDone: () => {
      windowMinimizeAnimations.delete(id);
      // A restore during the animation owns the element now.
      if (windowsMeta.minimized.some((entry) => entry.panelId === id)) {
        element.style.display = 'none';
      }
    },
  });
  if (animation) windowMinimizeAnimations.set(id, animation);
  return true;
}

export function restoreMinimizedPanel(id: string): boolean {
  const entry = windowsMeta.minimized.find((item) => item.panelId === id);
  if (!entry) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((item) => item.panelId !== id),
  });
  const panel = api?.getPanel(id);
  if (!panel) {
    openPanelByWindowId(id);
    return true;
  }
  const element = floatingElementForPanel(id);
  windowMinimizeAnimations.get(id)?.cancel();
  windowMinimizeAnimations.delete(id);
  if (element) element.style.display = '';
  panel.api.setActive();
  raiseFloatingWindow(id);
  syncStore();
  saveLayout();
  const finishRestore = () => {
    windowMinimizeAnimations.delete(id);
    // A minimize during the animation owns the element now.
    if (windowsMeta.minimized.some((item) => item.panelId === id)) return;
    if (entry.mode === 'tiled' && panel.api.location.type === 'floating') {
      toggleFloatPanelById(id);
      syncStore();
      saveLayout();
    }
  };
  if (!element) {
    finishRestore();
    return true;
  }
  const animation = animateWindowMinimize({
    element,
    panelId: id,
    direction: 'restore',
    ...windowMinimizeMotion(),
    onDone: finishRestore,
  });
  if (animation) windowMinimizeAnimations.set(id, animation);
  return true;
}

function openPanelByWindowId(id: string) {
  const path = pathFromPanelId(id);
  if (path) openFileInEditor(path, { permanent: true });
  else if (id === 'editor') {
    try {
      writeScopedMirror(DOCUMENT_APP_MODE_KEY, 'code');
    } catch {
      // ignore
    }
    openPanel('document');
  } else if ((PANEL_IDS as readonly string[]).includes(id)) openPanel(id as PanelId);
}

// --- workspaces -------------------------------------------------------------

function strippedBlob(): LayoutBlob | null {
  const blob = currentBlob();
  if (!blob) return null;
  const { windows: _windows, ...rest } = blob;
  return rest;
}

export function createWorkspace(): string {
  const slot = nextWorkspace(windowsMeta);
  setWindowsMeta({ ...windowsMeta, workspaces: [...windowsMeta.workspaces, slot] });
  switchWorkspace(slot.id);
  return slot.id;
}

export function switchWorkspace(id: string): boolean {
  if (!api || id === windowsMeta.activeWorkspaceId) return false;
  const target = windowsMeta.workspaces.find((slot) => slot.id === id);
  if (!target) return false;
  const current = strippedBlob();
  const workspaces = windowsMeta.workspaces.map((slot) =>
    slot.id === windowsMeta.activeWorkspaceId
      ? { ...slot, blob: current, tilingLayout: windowsMeta.tilingLayout }
      : slot,
  );
  const openIds = [
    ...(api?.groups ?? []).flatMap((group) => group.panels.map((panel) => panel.id)),
    ...windowsMeta.minimized.map((entry) => entry.panelId),
  ];
  const pending = [
    ...new Set([...target.pendingPanels, ...stickyPanelsToCarry(windowsMeta.sticky, openIds)]),
  ];
  setWindowsMeta({
    ...windowsMeta,
    workspaces: workspaces.map((slot) => (slot.id === id ? { ...slot, pendingPanels: [] } : slot)),
    activeWorkspaceId: id,
    tilingLayout: target.tilingLayout,
    minimized: [],
  });
  setPreservingWindowsMeta(true);
  try {
    if (target.blob && isValidBlob(target.blob)) loadLayout(target.blob);
    else resetLayout();
  } finally {
    setPreservingWindowsMeta(false);
  }
  for (const panelId of pending) openPanelByWindowId(panelId);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

export function switchWorkspaceByIndex(index: number): boolean {
  const slot = windowsMeta.workspaces[index];
  return slot ? switchWorkspace(slot.id) : false;
}

export function deleteWorkspace(id: string): boolean {
  if (!canDeleteWorkspace(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    workspaces: windowsMeta.workspaces.filter((slot) => slot.id !== id),
    // Rules pointing at the deleted workspace lose it, never retarget.
    rules: windowsMeta.rules.map((rule) =>
      rule.workspaceId === id ? omitUndefined({ ...rule, workspaceId: undefined }) : rule,
    ),
  });
  saveLayout();
  return true;
}

/** Rename a workspace (id unchanged, so rules/pending stay valid). */
export function renameWorkspace(id: string, name: string): boolean {
  const workspaces = renameWorkspaceSlot(windowsMeta.workspaces, id, name);
  if (!workspaces) return false;
  setWindowsMeta({ ...windowsMeta, workspaces });
  saveLayout();
  return true;
}

/** Reorder a workspace one step (switch-by-number follows order). */
export function reorderWorkspace(id: string, delta: -1 | 1): boolean {
  const workspaces = moveWorkspaceSlot(windowsMeta.workspaces, id, delta);
  if (!workspaces) return false;
  setWindowsMeta({ ...windowsMeta, workspaces });
  saveLayout();
  return true;
}

/** Switch to the next/previous workspace, wrapping around. */
export function switchAdjacentWorkspace(delta: -1 | 1): boolean {
  const id = adjacentWorkspaceId(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, delta);
  return id ? switchWorkspace(id) : false;
}

/** Move a panel to the adjacent workspace and follow it there. */
export function movePanelToAdjacentWorkspace(id: string, delta: -1 | 1): boolean {
  const target = adjacentWorkspaceId(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, delta);
  if (!target || !movePanelToWorkspace(id, target)) return false;
  return switchWorkspace(target);
}

// --- floating arrangement (slice 4) ----------------------------------------

export function floatingGroups(): DockGroup[] {
  return (api?.groups ?? []).filter(
    (group) => group.api.location.type === 'floating' && group.panels.length > 0,
  );
}

function placeFloatingGroup(group: DockGroup, rect: WindowRect) {
  const panel = group.activePanel ?? group.panels[0];
  if (!api || !panel) return;
  api.addFloatingGroup(group, rect);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: rect },
  });
}

/**
 * Off-screen recovery (UX §11): when the viewport shrinks (display
 * unplugged, window resized, foldable unfolded the other way), any
 * floating window stranded outside it clamps back fully inside and
 * its persisted geometry follows. Visible windows are untouched, so
 * per-display geometry survives a resize that still fits them.
 * Returns how many windows moved.
 */
export function recoverFloatingWindows(): number {
  const area = viewportRect();
  let moved = 0;
  for (const group of floatingGroups()) {
    const rect = groupRect(group);
    if (!rect) continue;
    const clamped = clampWindowRect(rect, area);
    if (
      clamped.x !== rect.x ||
      clamped.y !== rect.y ||
      clamped.width !== rect.width ||
      clamped.height !== rect.height
    ) {
      placeFloatingGroup(group, clamped);
      moved += 1;
    }
  }
  if (moved > 0) {
    applyStackingOrder();
    syncStore();
    saveLayout();
  }
  return moved;
}

/** Cascade every floating window diagonally; tiled peers untouched. */
export function cascadeFloatingWindows(): boolean {
  const groups = floatingGroups().filter(
    (group) =>
      !group.panels.some((panel) =>
        windowsMeta.minimized.some((entry) => entry.panelId === panel.id),
      ),
  );
  if (groups.length === 0) return false;
  const rects = cascadeRects(
    groups.map((group) => groupRect(group) ?? { x: 0, y: 0, width: 640, height: 480 }),
    viewportRect(),
  );
  groups.forEach((group, index) => {
    placeFloatingGroup(group, rects[index]!);
  });
  const activeId = api?.activePanel?.id;
  if (activeId) raiseFloatingWindow(activeId);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

/** Centre the active floating window in the viewport. */
export function centreActiveFloatingWindow(): boolean {
  const panel = api?.activePanel;
  if (!api || !panel || panel.api.location.type !== 'floating') return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  placeFloatingGroup(panel.group, centreRect(rect, viewportRect()));
  panel.api.setActive();
  raiseFloatingWindow(panel.id);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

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

/** Move a window's panel to another workspace (opens there on arrival). */
export function movePanelToWorkspace(id: string, workspaceId: string): boolean {
  const panel = api?.getPanel(id);
  if (!panel || workspaceId === windowsMeta.activeWorkspaceId) return false;
  if (!windowsMeta.workspaces.some((slot) => slot.id === workspaceId)) return false;
  setWindowsMeta({
    ...windowsMeta,
    workspaces: windowsMeta.workspaces.map((slot) =>
      slot.id === workspaceId
        ? { ...slot, pendingPanels: [...new Set([...slot.pendingPanels, id])] }
        : slot,
    ),
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
  });
  panel.api.close();
  syncStore();
  saveLayout();
  return true;
}

// --- desktop ops (slice 5) --------------------------------------------------

/** Toggle sticky: the panel follows across workspaces. */
export function toggleStickyPanelById(id: string): boolean {
  const sticky = toggleStickyPanel(windowsMeta.sticky, id);
  setWindowsMeta({ ...windowsMeta, sticky });
  saveLayout();
  return sticky.includes(id);
}

/** Show desktop: minimize every visible window; press again to restore. */
export function toggleShowDesktop(): boolean {
  if (!api) return false;
  const visible = listWindows()
    .filter((entry) => entry.mode !== 'minimized' && entry.mode !== 'edge')
    .flatMap((entry) => entry.panelIds);
  const plan = showDesktopPlan(
    visible,
    windowsMeta.minimized.map((entry) => entry.panelId),
    windowsMeta.showDesktopRestore,
  );
  if (plan.minimize.length === 0 && plan.restore.length === 0) return false;
  setWindowsMeta({ ...windowsMeta, showDesktopRestore: plan.nextRestoreList });
  for (const id of plan.minimize) minimizePanelById(id);
  for (const id of plan.restore) restoreMinimizedPanel(id);
  // Minimize/restore rewrite meta; re-assert the restore list.
  setWindowsMeta({ ...windowsMeta, showDesktopRestore: plan.nextRestoreList });
  syncStore();
  saveLayout();
  return true;
}

/** Duplicate the active workspace (same layout) and switch to the copy. */
export function duplicateActiveWorkspace(): string | null {
  const slot = nextWorkspace(windowsMeta);
  const workspaces = duplicateWorkspaceSlot(
    windowsMeta.workspaces,
    windowsMeta.activeWorkspaceId,
    slot.id,
    strippedBlob(),
  );
  if (!workspaces) return null;
  setWindowsMeta({ ...windowsMeta, workspaces });
  switchWorkspace(slot.id);
  return slot.id;
}

/** Arrange floating windows in a grid filling the viewport. */
export function arrangeFloatingGrid(): boolean {
  const groups = floatingGroups().filter(
    (group) =>
      !group.panels.some((panel) =>
        windowsMeta.minimized.some((entry) => entry.panelId === panel.id),
      ),
  );
  if (groups.length === 0) return false;
  const rects = floatingGridRects(groups.length, viewportRect(), Math.max(8, windowGap()));
  groups.forEach((group, index) => {
    placeFloatingGroup(group, rects[index]!);
  });
  const activeId = api?.activePanel?.id;
  if (activeId) raiseFloatingWindow(activeId);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

// --- scratchpad / special workspace (slice 6) -------------------------------

/** Hide a shown scratchpad panel, keeping its entry + geometry. */
function hideScratchpadPanel(id: string): boolean {
  const panel = api?.getPanel(id);
  const rect = panel ? groupRect(panel.group) : null;
  if (panel && !minimizePanelById(id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
    scratchpad: setScratchpadShown(windowsMeta.scratchpad, id, false, rect ?? undefined),
  });
  syncStore();
  saveLayout();
  return true;
}

/** Show a scratchpad panel as a centred floating peer. */
export function showScratchpadPanel(id: string): boolean {
  const entry = windowsMeta.scratchpad.find((item) => item.panelId === id);
  if (!entry) return false;
  if (!api?.getPanel(id)) openPanelByWindowId(id);
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  if (panel.api.location.type !== 'floating') toggleFloatPanelById(id);
  const floated = api.getPanel(id);
  if (!floated) return false;
  const floating = api.groups.filter((group) => group.api.location.type === 'floating');
  const index = floating.findIndex((group) => group.panels.some((item) => item.id === id));
  const element = floatingElements()[index];
  if (element) element.style.display = '';
  const rect = scratchpadRect(entry.rect, viewportRect());
  placeFloatingGroup(floated.group, rect);
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((item) => item.panelId !== id),
    scratchpad: setScratchpadShown(windowsMeta.scratchpad, id, true, rect),
  });
  floated.api.setActive();
  raiseFloatingWindow(id);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

/**
 * Send a panel to the scratchpad: it hides away and toggles back over
 * any workspace. Sending a shown scratchpad panel hides it again.
 */
export function sendPanelToScratchpad(id: string): boolean {
  const existing = windowsMeta.scratchpad.find((entry) => entry.panelId === id);
  if (existing?.shown) return hideScratchpadPanel(id);
  const panel = api?.getPanel(id);
  const minimized = windowsMeta.minimized.find((entry) => entry.panelId === id);
  if (!panel && !minimized) return false;
  const rect = panel ? groupRect(panel.group) : (minimized?.rect ?? null);
  if (panel && !minimizePanelById(id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
    scratchpad: sendToScratchpad(windowsMeta.scratchpad, id, rect),
  });
  syncStore();
  saveLayout();
  return true;
}

/**
 * Toggle the scratchpad: hide shown entries, else show the
 * longest-waiting hidden one (repeated toggles cycle through all).
 */
export function toggleScratchpad(): boolean {
  const plan = scratchpadTogglePlan(windowsMeta.scratchpad);
  if (!plan.show && plan.hide.length === 0) return false;
  setWindowsMeta({ ...windowsMeta, scratchpad: plan.entries });
  if (plan.show) return showScratchpadPanel(plan.show);
  for (const id of plan.hide) hideScratchpadPanel(id);
  return true;
}

/** Remove a panel from the scratchpad, back to a normal window. */
export function removePanelFromScratchpad(id: string): boolean {
  if (!windowsMeta.scratchpad.some((entry) => entry.panelId === id)) return false;
  setWindowsMeta({ ...windowsMeta, scratchpad: removeFromScratchpad(windowsMeta.scratchpad, id) });
  syncStore();
  saveLayout();
  return true;
}

// --- window rules -----------------------------------------------------------
// General customisation data (slice 2): how a panel opens. Applied when
// a panel is newly opened; exact-id rules are set from the context menu
// / commands, glob rules persist in the same meta.

export function setWindowRule(rule: WindowRule): void {
  setWindowsMeta({ ...windowsMeta, rules: upsertWindowRule(windowsMeta.rules, rule) });
  saveLayout();
}

export function updateWindowRule(originalMatch: string, rule: WindowRule): void {
  setWindowsMeta({
    ...windowsMeta,
    rules: replaceWindowRule(windowsMeta.rules, originalMatch, rule),
  });
  saveLayout();
}

export function reorderWindowRule(match: string, delta: -1 | 1): void {
  setWindowsMeta({ ...windowsMeta, rules: moveWindowRule(windowsMeta.rules, match, delta) });
  saveLayout();
}

export function clearWindowRule(match: string): void {
  setWindowsMeta({
    ...windowsMeta,
    rules: windowsMeta.rules.filter((rule) => rule.match !== match),
  });
  saveLayout();
}

export function windowRuleForPanel(id: string): WindowRule | null {
  return matchWindowRule(windowsMeta.rules, id);
}

/** Apply the matching rule to a just-opened panel. Returns applied. */
export function applyWindowRuleForPanel(id: string): boolean {
  const panel = api?.getPanel(id);
  const rule = windowRuleForPanel(id);
  if (!api || !panel || !rule) return false;
  if (rule.workspaceId && rule.workspaceId !== windowsMeta.activeWorkspaceId) {
    return movePanelToWorkspace(id, rule.workspaceId);
  }
  if (rule.mode === 'floating') {
    if (rule.snapZone) snapPanelById(id, rule.snapZone);
    else if (panel.api.location.type !== 'floating') toggleFloatPanelById(id);
  } else if (panel.api.location.type === 'floating') {
    toggleFloatPanelById(id);
  }
  if (rule.alwaysOnTop && !windowsMeta.alwaysOnTop.includes(id)) {
    toggleAlwaysOnTopById(id);
  }
  return true;
}

// --- layout presets (slice 7) -----------------------------------------------

/** Save the current arrangement as a named preset (auto-named if omitted). */
export function saveLayoutPreset(name?: string): string | null {
  const blob = strippedBlob();
  if (!blob) return null;
  const presetName = name?.trim() ? name : nextPresetName(windowsMeta.presets);
  const presets = upsertLayoutPreset(
    windowsMeta.presets,
    presetName,
    blob,
    windowsMeta.tilingLayout,
  );
  if (!presets) return null;
  setWindowsMeta({ ...windowsMeta, presets });
  saveLayout();
  return (
    presets.find((preset) => preset.name.toLowerCase() === presetName.trim().toLowerCase())?.id ??
    null
  );
}

/** Apply a preset to the active workspace (replaces its arrangement). */
export function applyLayoutPreset(id: string): boolean {
  const preset = windowsMeta.presets.find((entry) => entry.id === id);
  if (!api || !preset || !isValidBlob(preset.blob)) return false;
  setWindowsMeta({ ...windowsMeta, tilingLayout: preset.tilingLayout, minimized: [] });
  setPreservingWindowsMeta(true);
  try {
    loadLayout(preset.blob);
  } finally {
    setPreservingWindowsMeta(false);
  }
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}

export function applyLayoutPresetByIndex(index: number): boolean {
  const preset = windowsMeta.presets[index];
  return preset ? applyLayoutPreset(preset.id) : false;
}

export function deleteLayoutPreset(id: string): boolean {
  if (!windowsMeta.presets.some((preset) => preset.id === id)) return false;
  setWindowsMeta({ ...windowsMeta, presets: removeLayoutPreset(windowsMeta.presets, id) });
  saveLayout();
  return true;
}

export function renameLayoutPresetById(id: string, name: string): boolean {
  const presets = renameLayoutPreset(windowsMeta.presets, id, name);
  if (!presets) return false;
  setWindowsMeta({ ...windowsMeta, presets });
  saveLayout();
  return true;
}

// --- display zones (slice 8) ------------------------------------------------
// Virtual monitors inside the viewport: floating windows snap to a
// zone and move between zones keeping relative geometry, exactly the
// multi-monitor move semantic, ahead of native Tauri displays.

export function setDisplayZoneLayout(layout: DisplayZoneLayoutId): void {
  setWindowsMeta({ ...windowsMeta, displayZones: layout });
  saveLayout();
}

export function cycleDisplayZones(): DisplayZoneLayoutId {
  const next = cycleDisplayZoneLayout(windowsMeta.displayZones);
  setDisplayZoneLayout(next);
  return next;
}

/** Current zone rects in viewport coords. */
export function currentDisplayZoneRects(): WindowRect[] {
  return displayZoneRects(windowsMeta.displayZones, viewportRect(), windowGap());
}

/** Snap a window to display zone `index`; tiled windows float first. */
export function snapPanelToDisplayZone(id: string, index: number): boolean {
  const panel = api?.getPanel(id);
  const rect = currentDisplayZoneRects()[index];
  if (!api || !panel || !rect) return false;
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

export function snapActivePanelToDisplayZone(index: number): boolean {
  const id = api?.activePanel?.id;
  return id ? snapPanelToDisplayZone(id, index) : false;
}

/**
 * Move the active floating window to the next/previous display zone,
 * preserving relative position/size. Tiled windows snap-float into
 * the adjacent zone from the zone their centre sits in.
 */
export function moveActivePanelToAdjacentDisplayZone(delta: -1 | 1): boolean {
  const panel = api?.activePanel;
  if (!api || !panel) return false;
  const zones = currentDisplayZoneRects();
  const rect = groupRect(panel.group);
  if (!rect) return false;
  const current = displayZoneIndexForRect(zones, rect);
  const target = adjacentDisplayZoneIndex(zones.length, current, delta);
  if (target < 0) return false;
  if (panel.api.location.type !== 'floating') {
    return snapPanelToDisplayZone(panel.id, target);
  }
  const next = moveRectToDisplayZone(rect, zones[current]!, zones[target]!);
  placeFloatingGroup(panel.group, next);
  panel.api.setActive();
  raiseFloatingWindow(panel.id);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
