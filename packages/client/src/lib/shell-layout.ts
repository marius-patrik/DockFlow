/**
 * Shell layout edit mode: every piece of chrome (titlebar, status bar,
 * sidebar) is a registered element instance placed in a region. The config
 * below is persisted in the settings record (`general.shellLayout`,
 * localStorage + account sync). Until the user edits the layout there is no
 * stored config: the default is seeded from the older location settings
 * (omnibar / language menu / settings button), so those keep working.
 * Once a config exists it wins over the location settings.
 */

/** One function per file under ./shell-layout/; this entry re-exports the surface. */
export { createShellInstance } from './shell-layout/create-shell-instance';
export { defaultShellLayout } from './shell-layout/default-shell-layout';
export { findShellElementInstance } from './shell-layout/find-shell-element-instance';
export { findShellInstance } from './shell-layout/find-shell-instance';
export { isShellElementPlaced } from './shell-layout/is-shell-element-placed';
export { isShellElementVisible } from './shell-layout/is-shell-element-visible';
export { isShellRegionHidden } from './shell-layout/is-shell-region-hidden';
export { parseShellLayout } from './shell-layout/parse-shell-layout';
export { removeShellInstance } from './shell-layout/remove-shell-instance';
export type {
  BuiltinShellRegionId,
  ShellBarDef,
  ShellBarInstance,
  ShellBarPlacement,
  ShellElementInstance,
  ShellElementStyle,
  ShellLayoutConfig,
  ShellRegionId,
} from './shell-layout/shell-element-catalogue';
export {
  addShellBar,
  defaultShellBars,
  isBuiltinShellBar,
  isElementAllowedInBar,
  isFlexibleShellElement,
  parseShellBars,
  removeShellBar,
  resolveShellBars,
  SHELL_BARS,
  SHELL_ELEMENT_MAP,
  SHELL_ELEMENTS,
  SHELL_REGION_VISIBILITY_KEYS,
  SHELL_REGIONS,
  shellBarOrientation,
  shellBarsAt,
  withShellBarLabel,
  withShellBarOrder,
  withShellBarPlacement,
} from './shell-layout/shell-element-catalogue';
export { shellRegionForLocation } from './shell-layout/shell-region-for-location';
export { withShellElementLocation } from './shell-layout/with-shell-element-location';
export { withShellRegionVisibility } from './shell-layout/with-shell-region-visibility';
export { withShellRegionVisible } from './shell-layout/with-shell-region-visible';
