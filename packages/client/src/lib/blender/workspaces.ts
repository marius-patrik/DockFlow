/** Workspaces, editors & customisation engine (slice 37, §19):
 * pure, shared. Built-in workspace layouts, editor areas/regions,
 * context-sensitive properties tabs, preferences, theme codec,
 * studio-light library, quick favourites, pie menus, fuzzy search,
 * tooltips, status bar, layout persistence + multi-panel sync.
 * Mutations run server-side via blender.workspacesOperator. */

/** Split into declaration parts under ./workspaces/ so no single file is a god-file. */
export {
  PIE_MENUS,
  WORKSPACES_CATALOGUE,
} from './workspaces/part-01';
export {
  activeWorkspace,
  applyThemePreset,
  defaultPreferences,
  defaultWorkspaces,
  exportTheme,
  fuzzyScore,
  importTheme,
  makeArea,
  normalizeWorkspaces,
  propertiesTabsFor,
  searchMenus,
  tooltipFor,
  workspacesId,
} from './workspaces/part-02';
export {
  blenderDabPressure,
  blenderDragThresholdScale,
  blenderFontSize,
  blenderLineWidth,
  blenderOrbitStyle,
  blenderPixelRatio,
  blenderResolutionScale,
  blenderShowGizmos,
  blenderStudioLightIntensity,
  blenderToneExposure,
  blenderZoomToMouse,
  pushLayoutHistory,
  restoreLayout,
  serializeLayout,
  statusBar,
  workspacesReadout,
} from './workspaces/part-03';
