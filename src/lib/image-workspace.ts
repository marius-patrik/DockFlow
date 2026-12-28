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

export type {
  ImagePanelInfo,
  ImagePreferences,
  ImageWorkspace,
  MenuCustomisation,
  PerformanceEstimate,
  PrefValue,
  ShortcutSet,
  WorkspaceState,
} from './image-workspace/part-01';
/** Split into declaration parts under ./image-workspace/ so no single file is a god-file. */
export {
  activeWorkspace,
  allWorkspaces,
  BUILTIN_WORKSPACES,
  DEFAULT_PREFERENCES,
  DEFAULT_SHORTCUTS,
  deleteCustomWorkspace,
  exportShortcutSet,
  IMAGE_MENUS,
  IMAGE_PANELS,
  importShortcutSet,
  normalizeMenuCustomisation,
  normalizePreferences,
  normalizeWorkspace,
  preferenceDiffs,
  resetPreferences,
  resetWorkspace,
  saveCustomWorkspace,
  shortcutConflicts,
  toggleWorkspacePanel,
} from './image-workspace/part-01';
export type { ColourVision, ImageUnit, RecentDocument } from './image-workspace/part-02';
export {
  convertUnit,
  defaultWorkspaceState,
  HOME_TUTORIALS,
  homeRecent,
  imageCanvasCursor,
  imageChecker,
  imageClampPan,
  imageShowTooltips,
  imageUiFontScale,
  imageWheelZooms,
  imageZoomFactor,
  normalizeWorkspaceState,
  performanceEstimate,
  resolveImageCanvasColour,
  rulerTicks,
  simulateColourVision,
} from './image-workspace/part-02';
