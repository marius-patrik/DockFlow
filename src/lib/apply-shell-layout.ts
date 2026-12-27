import { updateSettingsValues } from '@/lib/settings';
import type { ShellLayoutConfig } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** Apply a layout change live; persist (debounced) into the settings record. */
export function applyShellLayout(config: ShellLayoutConfig, persist = true) {
  useAppStore.getState().setShellLayout(config, true);
  if (!persist) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    updateSettingsValues({ 'general.shellLayout': config });
  }, 400);
}
