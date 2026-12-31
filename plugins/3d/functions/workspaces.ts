/** Workspaces, editors & customisation engine (slice 37, §19):
 * pure, shared. Built-in workspace layouts, editor areas/regions,
 * context-sensitive properties tabs, preferences, theme codec,
 * studio-light library, quick favourites, pie menus, fuzzy search,
 * tooltips, status bar, layout persistence + multi-panel sync.
 * Mutations run server-side via blender.workspacesOperator. */

export { activeWorkspace } from './workspaces/active-workspace';
export { applyThemePreset } from './workspaces/apply-theme-preset';
export { blenderDabPressure } from './workspaces/blender-dab-pressure';
export { blenderDragThresholdScale } from './workspaces/blender-drag-threshold-scale';
export { blenderFontSize } from './workspaces/blender-font-size';
export { blenderLineWidth } from './workspaces/blender-line-width';
export { blenderOrbitStyle } from './workspaces/blender-orbit-style';
export { blenderPixelRatio } from './workspaces/blender-pixel-ratio';
export { blenderResolutionScale } from './workspaces/blender-resolution-scale';
export { blenderShowGizmos } from './workspaces/blender-show-gizmos';
export { blenderStudioLightIntensity } from './workspaces/blender-studio-light-intensity';
export { blenderToneExposure } from './workspaces/blender-tone-exposure';
export { blenderZoomToMouse } from './workspaces/blender-zoom-to-mouse';
export { defaultPreferences } from './workspaces/default-preferences';
export { defaultWorkspaces } from './workspaces/default-workspaces';
export { exportTheme } from './workspaces/export-theme';
export { fuzzyScore } from './workspaces/fuzzy-score';
export { importTheme } from './workspaces/import-theme';
export { makeArea } from './workspaces/make-area';
export { normalizeWorkspaces } from './workspaces/normalize-workspaces';
export { propertiesTabsFor } from './workspaces/properties-tabs-for';
export { pushLayoutHistory } from './workspaces/push-layout-history';
export { restoreLayout } from './workspaces/restore-layout';
export { searchMenus } from './workspaces/search-menus';
export { serializeLayout } from './workspaces/serialize-layout';
export { statusBar } from './workspaces/status-bar';
export { tooltipFor } from './workspaces/tooltip-for';
export {
  PIE_MENUS,
  WORKSPACES_CATALOGUE,
} from './workspaces/workspaces-catalogue';
export { workspacesId } from './workspaces/workspaces-id';
export { workspacesReadout } from './workspaces/workspaces-readout';
