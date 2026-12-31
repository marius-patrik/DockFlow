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
export { DISPLAY_ZONE_LAYOUTS } from '@/lib/window-manager/display-zones';
export { WINDOW_FOCUS_MODES } from '@/lib/window-manager/focus-policy';
export { windowIndexAtPoint } from '@/lib/window-manager/resize-window-rect';
export type { WindowRule } from '@/lib/window-manager/window-rules';
export { TILING_LAYOUTS } from '@/lib/window-manager/window-types';
export {
  initLayout,
  loadLayout,
  resetLayout,
  retitlePanels,
  stepLayoutArrangement,
} from './layout/blob';
export {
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
  requestClosePanelById,
  splitPanel,
  splitPanelById,
  togglePinPanelById,
} from './layout/panels';
export {
  applyTabBarPosition,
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
  focusWindowDirection,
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
  arrangeFloatingGrid,
  cascadeFloatingWindows,
  centreActiveFloatingWindow,
  clearWindowRule,
  createWorkspace,
  cycleDisplayZones,
  cycleFloatingWindow,
  deleteLayoutPreset,
  deleteWorkspace,
  duplicateActiveWorkspace,
  minimizePanelById,
  moveActivePanelToAdjacentDisplayZone,
  movePanelToAdjacentWorkspace,
  movePanelToWorkspace,
  recoverFloatingWindows,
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
  switchAdjacentWorkspace,
  switchWorkspace,
  switchWorkspaceByIndex,
  toggleScratchpad,
  toggleShowDesktop,
  toggleStickyPanelById,
  updateWindowRule,
} from './layout/workspaces';
