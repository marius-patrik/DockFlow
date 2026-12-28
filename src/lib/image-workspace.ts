/**
 * Slice 12 pure logic: workspaces + panel catalogue + menu/shortcut
 * customisation (§22), preferences model (§23), performance estimation,
 * units/rulers, transparency grid, colour-blind proof simulation (§25)
 * and the home-screen recent list. No DOM, no I/O: the server persists
 * the state per account and the panel renders it; every value is
 * normalised/clamped here so stored junk can never break the editor.
 * Dockflow's own shell customisation (profiles, theme vars, keybindings)
 * remains the outer layer — this is the Image panel's Photoshop-shaped
 * workspace/preference surface inside it, with no profile special cases.
 */

/** Split into declaration parts under ./image-workspace/ so no single file is a god-file. */
export {
  IMAGE_PANELS,
  BUILTIN_WORKSPACES,
  DEFAULT_SHORTCUTS,
  normalizeWorkspace,
  allWorkspaces,
  activeWorkspace,
  saveCustomWorkspace,
  deleteCustomWorkspace,
  resetWorkspace,
  toggleWorkspacePanel,
  IMAGE_MENUS,
  normalizeMenuCustomisation,
  shortcutConflicts,
  exportShortcutSet,
  importShortcutSet,
  DEFAULT_PREFERENCES,
  normalizePreferences,
  preferenceDiffs,
  resetPreferences,
} from './image-workspace/part-01';
export type {
  ImagePanelInfo,
  ImageWorkspace,
  MenuCustomisation,
  ShortcutSet,
  WorkspaceState,
  PrefValue,
  ImagePreferences,
  PerformanceEstimate,
} from './image-workspace/part-01';
export {
  performanceEstimate,
  convertUnit,
  rulerTicks,
  simulateColourVision,
  homeRecent,
  HOME_TUTORIALS,
  defaultWorkspaceState,
  normalizeWorkspaceState,
  resolveImageCanvasColour,
  imageWheelZooms,
  imageUiFontScale,
  imageShowTooltips,
  imageCanvasCursor,
  imageZoomFactor,
  imageClampPan,
  imageChecker,
} from './image-workspace/part-02';
export type { ImageUnit, ColourVision, RecentDocument } from './image-workspace/part-02';
