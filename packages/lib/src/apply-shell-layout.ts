import { updateSettingsValues } from './settings';
import { getShellHost } from './shell-host/get-shell-host';
import {
  isShellRegionHidden,
  SHELL_REGION_VISIBILITY_KEYS,
  type ShellLayoutConfig,
} from './shell-layout';

let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** Apply a layout change live; persist (debounced) into the settings
 * record, keeping the Settings → Layout visibility switches in sync. */
export function applyShellLayout(config: ShellLayoutConfig, persist = true) {
  getShellHost().setShellLayout(config, true);
  if (!persist) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const visibility = Object.fromEntries(
      Object.entries(SHELL_REGION_VISIBILITY_KEYS).map(([id, key]) => [
        key,
        !isShellRegionHidden(config, id),
      ]),
    );
    updateSettingsValues({ 'general.shellLayout': config, ...visibility });
  }, 400);
}
