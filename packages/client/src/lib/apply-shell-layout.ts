import {
  isShellRegionHidden,
  SHELL_REGION_VISIBILITY_KEYS,
  SHELL_REGIONS,
  type ShellLayoutConfig,
} from '@/lib/shell-layout';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useAppStore } from '@/store/app-store';

let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** Apply a layout change live; persist (debounced) into the settings
 * record, keeping the Settings → Layout visibility switches in sync. */
export function applyShellLayout(config: ShellLayoutConfig, persist = true) {
  useAppStore.getState().setShellLayout(config, true);
  if (!persist) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const visibility = Object.fromEntries(
      SHELL_REGIONS.map(({ id }) => [
        SHELL_REGION_VISIBILITY_KEYS[id],
        !isShellRegionHidden(config, id),
      ]),
    );
    updateSettingsValues({ 'general.shellLayout': config, ...visibility });
  }, 400);
}
