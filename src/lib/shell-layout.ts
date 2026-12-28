/**
 * Shell layout edit mode: every piece of chrome (titlebar, status bar,
 * sidebar) is a registered element instance placed in a region. The config
 * below is persisted in the settings record (`general.shellLayout`,
 * localStorage + account sync). Until the user edits the layout there is no
 * stored config: the default is seeded from the older location settings
 * (omnibar / language menu / settings button), so those keep working.
 * Once a config exists it wins over the location settings.
 */

/** Split into declaration parts under ./shell-layout/ so no single file is a god-file. */
export {
  SHELL_REGIONS,
  isShellRegionHidden,
  withShellRegionVisible,
  isShellElementVisible,
  SHELL_ELEMENTS,
  SHELL_ELEMENT_MAP,
  createShellInstance,
  defaultShellLayout,
} from './shell-layout/part-01';
export type {
  ShellRegionId,
  ShellElementStyle,
  ShellElementInstance,
  ShellLayoutConfig,
  ShellElementDef,
  ShellLayoutSeed,
} from './shell-layout/part-01';
export {
  parseShellLayout,
  isShellElementPlaced,
  findShellInstance,
  removeShellInstance,
  findShellElementInstance,
  withShellElementLocation,
  shellRegionForLocation,
} from './shell-layout/part-02';
