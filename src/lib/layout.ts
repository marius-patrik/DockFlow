/**
 * Layout subsystem facade: implementation split into cohesive modules
 * under ./layout/ (core state, edge areas/actions, sync, blob, panels,
 * windows, workspaces); this entry re-exports exactly the original
 * public API so importers are unchanged.
 */

import { registerEditorOpener } from '@/store/app-store';
import { api } from './layout/core';
import { openFileInEditor } from './layout/panels';

if (api) {
  // Module was hot-reloaded while Dockview stayed mounted: re-register the
  // editor opener (store module may have reloaded too) so openFile works.
  registerEditorOpener((path, options) => openFileInEditor(path, options));
}

export * from '@/lib/layout/panel-registry';
export { DISPLAY_ZONE_LAYOUTS, type DisplayZoneLayoutId } from '@/lib/window-manager/display-zones';
export { WINDOW_FOCUS_MODES } from '@/lib/window-manager/focus-policy';
export { windowIndexAtPoint } from '@/lib/window-manager/resize-window-rect';
export type {
  WindowModeKind,
  WindowModeState,
} from '@/lib/window-manager/window-mode';
export type { WindowRule } from '@/lib/window-manager/window-rules';
export type {
  Direction,
  SnapZone,
  TilingLayoutId,
  WindowMode,
  WindowRect,
} from '@/lib/window-manager/window-types';
export { TILING_LAYOUTS } from '@/lib/window-manager/window-types';
export type { SecondaryPanelLocation, SecondarySidebarSide } from '@/store/app-store';
export { initLayout, loadLayout, resetLayout, retitlePanels } from './layout/blob';
export {
  type EdgeAreaId,
  getDockviewApi,
  getWindowsMeta,
  setLayoutSyncHandler,
  useWindowsMeta,
} from './layout/core';
export {
  applySecondaryEnabledSettings,
  applyZenModeAreas,
  closeSecondaryPanel,
  closeSecondarySidebar,
  edgeAreaOfGroup,
  isSecondaryAreaEnabled,
  openPanelInSecondary,
  openPanelInSecondarySidebar,
  setSecondaryPanelLocation,
  setSecondarySidebarSide,
  setSecondarySidebarVisible,
  setSecondarySidebarWidth,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from './layout/edge-actions';
export {
  isSecondaryLocation,
  isSecondarySidebarSide,
  SECONDARY_GROUP_ID,
  SECONDARY_SIDEBAR_GROUP_ID,
} from './layout/edge-areas';
export {
  activatePanelById,
  applyEditorGroupLayout,
  closeActivePanel,
  closeOtherPanels,
  closePanelById,
  closePanelsToRight,
  closeSavedPanels,
  floatActivePanel,
  floatGroup,
  floatPanelById,
  focusEditorGroup,
  focusFirstEditorGroup,
  keepEditorTabOpen,
  maximizeActivePanel,
  maximizePanelById,
  moveActivePanelToSecondarySidebar,
  openDocumentFile,
  openFileInEditor,
  openPanel,
  openPanelInGroup,
  openSearchEditor,
  reopenClosedEditor,
  splitPanel,
  splitPanelById,
  togglePinPanelById,
} from './layout/panels';
export {
  applyTabBarPosition,
  type DockAreaState,
  ensureLayoutWiring,
  saveLayout,
  type TabBarPosition,
  useDockAreaState,
} from './layout/sync';
export {
  applyTilingLayout,
  cycleTilingLayout,
  cycleWindowFocusModeSetting,
  equalizeSplits,
  exitWindowMode,
  focusWindowDirection,
  getWindowModeState,
  listWindows,
  moveActiveWindow,
  navigateFocusHistory,
  pictureInPicturePanelById,
  raiseFloatingWindow,
  resizeActiveWindow,
  setWindowFocusMode,
  snapActivePanel,
  snapPanelById,
  stackWindowById,
  swapWindowDirection,
  swapWindowsByPanelId,
  toggleAlwaysOnTopById,
  toggleFloatActivePanel,
  toggleFloatPanelById,
  toggleWindowMode,
  useWindowModeState,
  type WindowInfo,
  windowFocusMode,
} from './layout/windows';
export {
  applyLayoutPreset,
  applyLayoutPresetByIndex,
  applyWindowRuleForPanel,
  arrangeFloatingGrid,
  cascadeFloatingWindows,
  centreActiveFloatingWindow,
  clearWindowRule,
  createWorkspace,
  currentDisplayZoneRects,
  cycleDisplayZones,
  cycleFloatingWindow,
  deleteLayoutPreset,
  deleteWorkspace,
  duplicateActiveWorkspace,
  minimizePanelById,
  moveActivePanelToAdjacentDisplayZone,
  movePanelToAdjacentWorkspace,
  movePanelToWorkspace,
  removePanelFromScratchpad,
  renameLayoutPresetById,
  renameWorkspace,
  reorderWindowRule,
  reorderWorkspace,
  restoreMinimizedPanel,
  saveLayoutPreset,
  sendPanelToScratchpad,
  setDisplayZoneLayout,
  setWindowRule,
  showScratchpadPanel,
  snapActivePanelToDisplayZone,
  snapPanelToDisplayZone,
  switchAdjacentWorkspace,
  switchWorkspace,
  switchWorkspaceByIndex,
  toggleScratchpad,
  toggleShowDesktop,
  toggleStickyPanelById,
  updateWindowRule,
  windowRuleForPanel,
} from './layout/workspaces';
