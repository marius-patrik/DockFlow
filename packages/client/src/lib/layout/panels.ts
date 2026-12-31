/**
 * Panel operations: close/pin/float/split/open panel, editor/document/search opens. Split from layout.ts.
 */

import i18n from '@/i18n';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { DOCUMENT_FILE_COMPONENT, documentPanelId, documentPathFromPanelId } from '@/lib/document';
import { type EditorGroupFocusTarget, editorGroupFocusIndex } from '@/lib/editor-group-focus';
import {
  distributePanels,
  type EditorGroupLayoutId,
  editorGroupLayoutPreset,
} from '@/lib/editor-group-layout';
import {
  EDITOR_FILE_COMPONENT,
  EDITOR_FILE_TAB,
  editorPanelId,
  PANEL_IDS,
  type PanelId,
  panelTitle,
  pathFromPanelId,
  SEARCH_EDITOR_COMPONENT,
  SEARCH_EDITOR_PREFIX,
  TERMINAL_SESSION_COMPONENT,
} from '@/lib/layout/panel-registry';
import { animatePanelOrigin } from '@/lib/motion-origin/animate-panel-origin';
import { findPanelMotionTarget } from '@/lib/motion-origin/find-panel-motion-target';
import { takeMotionOrigin } from '@/lib/motion-origin/take-motion-origin';
import {
  closableTabIds,
  popClosedFile,
  pushClosedFile,
  savedClosableTabIds,
} from '@/lib/pinned-tabs';
import { decidePreviewOpen, keepPreviewOpen } from '@/lib/preview-tabs';
import { getSettingsValues } from '@/lib/settings';
import { isTerminalPanelId } from '@/lib/terminal-sessions/is-terminal-panel-id';
import { nextTerminalSessionId } from '@/lib/terminal-sessions/next-terminal-session-id';
import { normalizeSearchEditorSpec } from '@/lib/workspace-search/normalize-search-editor-spec';
import type { SearchEditorSpec } from '@/lib/workspace-search/search-editor-spec';
import { searchEditorTitle } from '@/lib/workspace-search/search-editor-title';
import { useAppStore } from '@/store/app-store';
import { addPanel } from './blob';
import { api, type DockGroup, loadPinnedPanelIds, savePinnedPanelIds } from './core';
import { openPanelInSecondarySidebar } from './edge-actions';
import {
  areaGroup,
  areaOfGroup,
  areaState,
  groupPosition,
  openTargetGroup,
  panelArea,
  revealArea,
  revealPanel,
} from './edge-areas';
import { saveLayout, syncStore } from './sync';
import { applyWindowRuleForPanel } from './workspaces';

/** Record an editor tab on the recently-closed stack (Ctrl+Shift+T)
 * before it closes. Preview replacement bypasses this on purpose:
 * auto-closed previews are not user closes. */
function recordClosedEditor(panel: { id: string } | undefined) {
  if (!panel) return;
  const path = pathFromPanelId(panel.id);
  if (!path) return;
  const store = useAppStore.getState();
  store.setClosedFiles(pushClosedFile(store.closedFiles, path));
}

const closingPanels = new Set<string>();

export function closePanelById(id: string) {
  if (closingPanels.has(id)) return;
  const panel = api?.getPanel(id);
  if (!panel) return;
  recordClosedEditor(panel);
  const finish = () => {
    closingPanels.delete(id);
    panel.api.close();
    syncStore();
  };
  // Closing reverses the opening path (UX §9): the panel shrinks back
  // into its tab (or pinned button). Inactive/hidden panels and
  // reduced motion close instantly inside animatePanelOrigin.
  const { element, returnRect } = findPanelMotionTarget(id);
  if (!element || !panel.api.isActive) {
    finish();
    return;
  }
  closingPanels.add(id);
  animatePanelOrigin({ element, origin: returnRect, direction: 'exit', onDone: finish });
}

/** Pin/unpin a tab (own state: Dockview PinnedTabs is enterprise-only;
 * bulk-close operations spare pinned tabs, tab shows pin marker). Pinning an editor
 * tab also makes it permanent (ends preview state). */
export function togglePinPanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const pinnedSet = loadPinnedPanelIds();
  const next = !pinnedSet.has(id);
  if (next) pinnedSet.add(id);
  else pinnedSet.delete(id);
  savePinnedPanelIds();
  const path = pathFromPanelId(id);
  if (next && path) keepEditorTabOpen(path);
  syncStore();
  saveLayout();
}

/** Reopen the most recently closed editor (Ctrl+Shift+T), as a
 * permanent tab. No-op when the stack is empty/all open. */
export function reopenClosedEditor() {
  const store = useAppStore.getState();
  const { path, rest } = popClosedFile(store.closedFiles, new Set(store.openFiles));
  store.setClosedFiles(rest);
  if (path) openFileInEditor(path, { permanent: true });
}

/** Tab context-menu operations, all by panel id so right-clicking a
 * non-active tab acts on THAT tab, never the active one. */
export function activatePanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  revealPanel(panel);
  syncStore();
  animatePanelEnterFromOrigin(id);
}

/** An already-mounted panel revealed from its dock icon/tab grows
 * from that control (UX §9); no fresh origin, no animation. */
function animatePanelEnterFromOrigin(id: string) {
  const origin = takeMotionOrigin(id);
  if (!origin) return;
  requestAnimationFrame(() => {
    const { element } = findPanelMotionTarget(id);
    if (element) animatePanelOrigin({ element, origin, direction: 'enter' });
  });
}

/** Focus an editor group by 1-based number or 'last': activate its
 * active panel. Edge groups (secondary panel/sidebar) are not editor
 * groups. A numbered group that does not exist leaves focus unchanged. */
export function focusEditorGroup(target: EditorGroupFocusTarget): boolean {
  if (!api) return false;
  const groups = api.groups.filter((entry) => !areaOfGroup(entry) && entry.activePanel);
  const group = groups[editorGroupFocusIndex(groups.length, target)];
  if (!group?.activePanel) return false;
  group.activePanel.api.setActive();
  syncStore();
  return true;
}

export function focusFirstEditorGroup(): boolean {
  return focusEditorGroup(1);
}

/** Move the active panel into the secondary sidebar. Only plain
 * panel ids move; file/browser/document tabs stay where they are. */
export function moveActivePanelToSecondarySidebar(): boolean {
  const activeId = api?.activePanel?.id;
  if (!activeId || !(PANEL_IDS as readonly string[]).includes(activeId)) return false;
  openPanelInSecondarySidebar(activeId as PanelId);
  return true;
}

export function closeOtherPanels(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const pinned = loadPinnedPanelIds();
  const closable = new Set(
    closableTabIds(
      panel.group.panels.map((p) => p.id),
      pinned,
      id,
    ),
  );
  for (const other of [...panel.group.panels]) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  panel.api.setActive();
  syncStore();
}

export function closePanelsToRight(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const panels = panel.group.panels;
  const index = panels.findIndex((entry) => entry.id === id);
  const pinned = loadPinnedPanelIds();
  const closable = new Set(
    closableTabIds(
      panels.slice(index + 1).map((p) => p.id),
      pinned,
      id,
    ),
  );
  for (const other of panels.slice(index + 1)) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  syncStore();
}

/** Close every saved (clean, unpinned) editor tab in the group of the
 * tab `id` was invoked on. Dirty editors, pinned tabs and non-editor
 * panels stay; each closed editor joins the recently-closed stack. */
export function closeSavedPanels(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const dirtyPaths = new Set(
    Object.entries(useAppStore.getState().dirtyFiles)
      .filter(([, dirty]) => dirty)
      .map(([path]) => path),
  );
  const closable = new Set(
    savedClosableTabIds(
      panel.group.panels.map((p) => p.id),
      loadPinnedPanelIds(),
      dirtyPaths,
    ),
  );
  for (const other of [...panel.group.panels]) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  syncStore();
}

export function floatPanelById(id: string, preferred?: { width: number; height: number }) {
  const panel = api?.getPanel(id);
  if (!panel || panel.api.location.type === 'floating') return;
  const geometry = floatGeometry(panel.group);
  if (preferred) {
    geometry.width = Math.min(preferred.width, window.innerWidth - 32);
    geometry.height = Math.min(preferred.height, window.innerHeight - 32);
    geometry.x = Math.min(geometry.x, window.innerWidth - geometry.width - 16);
    geometry.y = Math.min(geometry.y, window.innerHeight - geometry.height - 16);
  }
  api?.addFloatingGroup(panel, geometry);
  syncStore();
  saveLayout();
}

export function maximizePanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel || !api) return;
  if (api.hasMaximizedGroup()) {
    api.exitMaximizedGroup();
  } else {
    panel.api.setActive();
    api.maximizeGroup(panel);
  }
  syncStore();
}

export function splitPanelById(direction: 'right' | 'below', id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel || panel.group.panels.length <= 1) return false;
  const group = api.addGroup({ referencePanel: panel, direction });
  panel.api.moveTo({ group });
  panel.api.setActive();
  syncStore();
  return true;
}

/** Dockview position that lands a new tab inside `group` (empty
 * groups are referenced directly; there is no panel to anchor to). */
function withinGroup(group: DockGroup) {
  const reference = group.activePanel ?? group.panels[0];
  return reference
    ? { referencePanel: reference, direction: 'within' as const }
    : { referenceGroup: group, direction: 'within' as const };
}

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

/** Generic open: existing panels are revealed where they live; new
 * panels go to the last active area (see open-target doc above). */
export function openPanel(id: PanelId) {
  if (!api) return;
  const existing = api.getPanel(id);
  if (existing) {
    if (!isTerminalPanelId(id)) existing.api.setTitle(panelTitle(id));
    revealPanel(existing);
    syncStore();
    animatePanelEnterFromOrigin(id);
    return;
  }
  const target = openTargetGroup();
  if (target) {
    addPanel(id, withinGroup(target));
    api.getPanel(id)?.api.setActive();
  } else {
    addPanel(id);
  }
  applyWindowRuleForPanel(id);
  syncStore();
}

/**
 * Split: with a panel id, open/move that panel into a new group in the given
 * direction from the active panel; without one, move the active panel itself
 * into a new group (no-op when it is alone in its group).
 */
export function splitPanel(direction: 'right' | 'below', id?: PanelId): boolean {
  if (!api) return false;
  const active = api.activePanel;
  if (id) {
    const existing = api.getPanel(id);
    if (!existing) {
      addPanel(id, active ? { referencePanel: active, direction } : undefined);
      syncStore();
      return true;
    }
    if (existing === active) return splitPanel(direction);
    const group = api.addGroup({
      referencePanel: active ?? existing,
      direction,
    });
    existing.api.moveTo({ group });
    existing.api.setActive();
    syncStore();
    return true;
  }
  if (!active) return false;
  if (active.group.panels.length <= 1) return false;
  const group = api.addGroup({ referencePanel: active, direction });
  active.api.moveTo({ group });
  active.api.setActive();
  syncStore();
  return true;
}

/**
 * Open an additional terminal session as a real Dockview tab
 * (`terminal:<n>`, own PTY), in the group of `fromPanelId` (default:
 * the active panel) or split `direction` from it. `profile` travels in
 * Dockview params so the tab restores with its profile. The first
 * session stays the plain `terminal` panel (openPanel).
 */
export function openTerminalSession(options?: {
  direction?: 'right' | 'below' | undefined;
  fromPanelId?: string | undefined;
  profile?: string | undefined;
}): string | null {
  if (!api) return null;
  const from =
    (options?.fromPanelId ? api.getPanel(options.fromPanelId) : undefined) ?? api.activePanel;
  const id = nextTerminalSessionId(api.panels.map((panel) => panel.id));
  const position = from
    ? options?.direction
      ? { referencePanel: from, direction: options.direction }
      : withinGroup(from.group)
    : undefined;
  api.addPanel({
    id,
    component: TERMINAL_SESSION_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: panelTitle(id),
    params: { profile: options?.profile },
    ...(position ? { position } : {}),
  });
  api.getPanel(id)?.api.setActive();
  syncStore();
  return id;
}

/**
 * Apply an editor group layout preset to the main grid: create the
 * preset's group slots (splitting from earlier slots per the preset
 * data), redistribute the grid panels across them in tab order, and
 * let the emptied surplus groups collapse away. Edge areas and
 * floating groups are untouched. Returns false when there is no grid
 * panel to arrange (an all-empty preset would be invisible anyway).
 */
export function applyEditorGroupLayout(id: EditorGroupLayoutId): boolean {
  const preset = editorGroupLayoutPreset(id);
  if (!api || !preset) return false;
  const gridGroups = api.groups.filter((group) => group.api.location.type === 'grid');
  const panels = gridGroups.flatMap((group) => group.panels);
  if (panels.length === 0) return false;
  const activeId = api.activePanel?.id;
  const first = gridGroups[0] ?? api.addGroup();
  const slots = [first];
  for (const slot of preset.slots.slice(1)) {
    const reference = slots[slot.from ?? 0] ?? first;
    slots.push(api.addGroup({ referenceGroup: reference, direction: slot.direction ?? 'right' }));
  }
  const distribution = distributePanels(
    panels.map((panel) => panel.id),
    slots.length,
  );
  distribution.forEach((panelIds, slotIndex) => {
    for (const panelId of panelIds) {
      const panel = api?.getPanel(panelId);
      if (panel && panel.group.id !== (slots[slotIndex]?.id ?? '')) {
        panel.api.moveTo({ group: slots[slotIndex]! });
      }
    }
  });
  const active = activeId ? api.getPanel(activeId) : undefined;
  (active ?? panels[0])?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}

/**
 * Close a tab with the same guards as its close button: dirty-editor
 * confirm (`general.confirmCloseDirty`) and terminal-session confirm.
 * Every user-initiated close routes here — tab button, Cmd/Ctrl+W
 * (`window.close-panel`), palette, menus — so no path silently discards
 * unsaved work or kills a terminal session. Resolves true when closed.
 */
export async function requestClosePanelById(id: string, label?: string): Promise<boolean> {
  const panel = api?.getPanel(id);
  if (!panel) return false;
  const name = label ?? panel.api.title ?? id;
  // Editor/document/pdf tabs carry their file path in the panel id;
  // dirty state is keyed by that path (same derivation as the tab).
  const path = pathFromPanelId(id) ?? documentPathFromPanelId(id);
  const dirty = path ? Boolean(useAppStore.getState().dirtyFiles[path]) : false;
  if (
    dirty &&
    getSettingsValues()['general.confirmCloseDirty'] !== false &&
    !(await requestConfirm({
      title: i18n.t('confirmDialog.closeDirtyTitle', { label: name }),
      description: i18n.t('confirmDialog.closeDirtyBody', { label: name }),
      actionLabel: i18n.t('confirmDialog.closeAnyway'),
      destructive: true,
    }))
  ) {
    return false;
  }
  // Terminal sessions do not survive panel close: warn first (§20).
  if (
    (id === 'terminal' || id.startsWith('terminal:')) &&
    !(await requestConfirm({
      title: i18n.t('panelUx.terminalCloseTitle'),
      description: i18n.t('panelUx.terminalCloseBody'),
      actionLabel: i18n.t('panelUx.terminalCloseAction'),
      destructive: true,
    }))
  ) {
    return false;
  }
  closePanelById(id);
  return true;
}

export function closeActivePanel() {
  const active = api?.activePanel;
  if (!active) return;
  void requestClosePanelById(active.id);
}

/** Initial floating-window geometry: near the source group, capped, and
 * clamped fully inside the viewport (positions are viewport coords). */
export function floatGeometry(group: DockGroup) {
  const box = group.api.boundingBox;
  // boundingBox is relative to the Dockview root, not the viewport —
  // add the root's viewport offset or the window spawns shifted up/left
  // by the titlebar/sidebar (overlapping the titlebar).
  const root = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  const width = Math.min(720, Math.max(320, box?.width ?? 720), window.innerWidth - 32);
  const height = Math.min(480, Math.max(240, box?.height ?? 480), window.innerHeight - 32);
  const x = Math.min(
    Math.max(16, (root?.left ?? 0) + (box?.left ?? 120) + 24),
    window.innerWidth - width - 16,
  );
  const y = Math.min(
    Math.max(16, (root?.top ?? 0) + (box?.top ?? 80) + 24),
    window.innerHeight - height - 16,
  );
  return { x, y, width, height };
}

/**
 * Float a whole group from ANY area (main grid, either edge group, or
 * an existing floating group — the last is a no-op). Dockview's
 * addFloatingGroup silently early-returns for edge groups, so the
 * area's panels first move into a fresh main-grid group, which then
 * floats; the emptied area collapses + hides (intent cleared, like
 * its close button but without closing tabs).
 */
export function floatGroup(group: DockGroup) {
  if (!api || group.panels.length === 0) return;
  const location = group.api.location.type;
  if (location === 'floating') return;
  const geometry = floatGeometry(group);
  if (location !== 'edge') {
    api.addFloatingGroup(group, geometry);
  } else {
    const area = areaOfGroup(group) ?? panelArea;
    const position = groupPosition(group);
    const activeId = group.activePanel?.id;
    area.wantedOpen = false;
    const target = api.addGroup();
    for (const panel of [...group.panels]) {
      panel.api.moveTo({ group: target, skipSetActive: true });
    }
    api.addFloatingGroup(target, geometry);
    if (activeId) api.getPanel(activeId)?.api.setActive();
    const current = areaGroup(area);
    if (current && position) {
      current.api.collapse();
      api.setEdgeGroupVisible(position, false);
    }
  }
  syncStore();
  saveLayout();
}

export function floatActivePanel() {
  if (!api?.activePanel) return;
  if (api.activePanel.api.location.type === 'floating') return;
  api.addFloatingGroup(api.activePanel, floatGeometry(api.activePanel.group));
  syncStore();
  saveLayout();
}

export function maximizeActivePanel() {
  if (!api?.activePanel) return;
  if (api.hasMaximizedGroup()) {
    api.exitMaximizedGroup();
  } else {
    api.maximizeGroup(api.activePanel);
  }
  syncStore();
}

/** Keep the named editor tab open permanently (ends preview state). */
export function keepEditorTabOpen(path: string) {
  const store = useAppStore.getState();
  store.setPreviewFile(keepPreviewOpen(store.previewFile, path));
}

/** Open (or focus) the editor tab for a file. With `editor.previewTabs`
 * on (VS Code profile data), a non-permanent open reuses the single
 * preview slot: the previous clean preview tab closes and this file
 * shows italic until double-click / edit / Keep Open. */
export function openFileInEditor(path: string, options?: { permanent?: boolean }) {
  if (!api) return;
  const id = editorPanelId(path);
  const existing = api.getPanel(id);
  const store = useAppStore.getState();
  const decision = decidePreviewOpen({
    enabled: getSettingsValues()['editor.previewTabs'] === true,
    permanent: options?.permanent === true,
    currentPreview: store.previewFile,
    path,
    previewDirty: store.previewFile ? Boolean(store.dirtyFiles[store.previewFile]) : false,
    alreadyOpen: Boolean(existing),
  });
  store.setPreviewFile(decision.preview);
  if (decision.closePreview) {
    api.getPanel(editorPanelId(decision.closePreview))?.api.close();
  }
  if (existing) {
    existing.api.setTitle(path.split('/').pop() ?? path);
    revealPanel(existing);
    syncStore();
    return;
  }
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: EDITOR_FILE_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: path.split('/').pop() ?? path,
    params: { path },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}

/** Open (or focus) the Document tab for a file. */
export function openDocumentFile(path: string) {
  if (!api) return;
  const id = documentPanelId(path);
  const existing = api.getPanel(id) ?? api.getPanel(`pdf:${path}`);
  if (existing) {
    revealPanel(existing);
    syncStore();
    return;
  }
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: DOCUMENT_FILE_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: path.split('/').pop() ?? path,
    params: { path },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}

/**
 * Open a new search editor tab (VS Code §10). The spec travels in
 * Dockview params so the tab restores with the layout; the panel
 * mirrors edits to localStorage per panel id. Without a spec, the
 * context-lines default comes from
 * `search.searchEditor.defaultNumberOfContextLines`.
 */
export function openSearchEditor(spec?: Partial<SearchEditorSpec>) {
  if (!api) return;
  const setting = getSettingsValues()['search.searchEditor.defaultNumberOfContextLines'];
  const normalized = normalizeSearchEditorSpec(
    spec ?? {},
    typeof setting === 'number' && Number.isFinite(setting) ? setting : 1,
  );
  const id = `${SEARCH_EDITOR_PREFIX}${crypto.randomUUID()}`;
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: SEARCH_EDITOR_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: searchEditorTitle(normalized),
    params: { spec: normalized },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}
