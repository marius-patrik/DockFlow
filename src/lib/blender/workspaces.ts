/** Workspaces, editors & customisation engine (slice 37, §19):
 * pure, shared. Built-in workspace layouts, editor areas/regions,
 * context-sensitive properties tabs, preferences, theme codec,
 * studio-light library, quick favourites, pie menus, fuzzy search,
 * tooltips, status bar, layout persistence + multi-panel sync.
 * Mutations run server-side via blender.workspacesOperator. */

/** Split into declaration parts under ./workspaces/ so no single file is a god-file. */
export { WORKSPACES_CATALOGUE, PIE_MENUS } from './workspaces/part-01';
export {
  workspacesId,
  makeArea,
  defaultPreferences,
  normalizeWorkspaces,
  activeWorkspace,
  propertiesTabsFor,
  fuzzyScore,
  searchMenus,
  tooltipFor,
  exportTheme,
  importTheme,
  applyThemePreset,
} from './workspaces/part-02';
export {
  serializeLayout,
  restoreLayout,
  pushLayoutHistory,
  statusBar,
  integrationContract,
  workspacesReadout,
  blenderResolutionScale,
  blenderShowGizmos,
  blenderPixelRatio,
  blenderLineWidth,
  blenderFontSize,
  blenderDragThresholdScale,
  blenderDabPressure,
  blenderZoomToMouse,
  blenderOrbitStyle,
  blenderToneExposure,
  blenderStudioLightIntensity,
} from './workspaces/part-03';
