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
    // A newer layout (profile/settings apply, another edit) replaced
    // this config while the debounce ran: persisting the captured
    // config would roll the live layout back on its own. The newer
    // layout's own persist path owns saving it.
    const live = getShellHost().shellLayoutState()?.config;
    if (live && live !== config) return;
    const visibility = Object.fromEntries(
      Object.entries(SHELL_REGION_VISIBILITY_KEYS).map(([id, key]) => [
        key,
        !isShellRegionHidden(config, id),
      ]),
    );
    updateSettingsValues({ 'general.shellLayout': config, ...visibility });
  }, 400);
}
