/**
 * Shell layout edit mode: every piece of chrome (titlebar, status bar,
 * sidebar) is a registered element instance placed in a region. The config
 * below is persisted in the settings record (`general.shellLayout`,
 * localStorage + account sync). Until the user edits the layout there is no
 * stored config: the default is seeded from the older location settings
 * (omnibar / language menu / settings button), so those keep working.
 * Once a config exists it wins over the location settings.
 */

export type {
  BuiltinShellRegionId,
  ShellBarDef,
  ShellBarInstance,
  ShellBarPlacement,
  ShellElementInstance,
  ShellElementStyle,
  ShellLayoutConfig,
  ShellRegionId,
} from './shell-layout/part-01';
/** Split into declaration parts under ./shell-layout/ so no single file is a god-file. */
export {
  addShellBar,
  createShellInstance,
  defaultShellBars,
  defaultShellLayout,
  isBuiltinShellBar,
  isElementAllowedInBar,
  isFlexibleShellElement,
  isShellElementVisible,
  isShellRegionHidden,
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
  withShellRegionVisibility,
  withShellRegionVisible,
} from './shell-layout/part-01';
export {
  findShellElementInstance,
  findShellInstance,
  isShellElementPlaced,
  parseShellLayout,
  removeShellInstance,
  shellRegionForLocation,
  withShellElementLocation,
} from './shell-layout/part-02';
