import { formatWindowTitle } from '@dockflow/lib/workbench-options/format-window-title';
import { defaultValues } from '@/lib/default-values';
import type { SettingsValues } from '@/lib/settings-values';
import { activeFilePathFromPanelId } from '@/store/active-file-path-from-panel-id';
import { useAppStore } from '@/store/app-store';

export { defaultValues } from '@/lib/default-values';
export { loadLocalSettings } from '@/lib/load-local-settings';
export { mergeWithDefaults } from '@/lib/merge-with-defaults';
export { saveLocalSettings } from '@/lib/save-local-settings';
export type { SettingField, SettingSection, SettingsValues } from '@/lib/settings-values';

/** Mutable current values shared by the split settings units. */
export const settingsState: { currentValues: SettingsValues } = { currentValues: defaultValues() };

export const settingsListeners = new Set<() => void>();

// (applySettings covers template changes; this covers tab switches).
let lastTitlePanelId: string | null = null;

useAppStore.subscribe((state) => {
  if (state.activePanelId === lastTitlePanelId) return;
  lastTitlePanelId = state.activePanelId;
  const template = settingsState.currentValues['window.title'];
  if (typeof template === 'string' && template.trim()) {
    document.title = formatWindowTitle(template, {
      activeFilePath: activeFilePathFromPanelId(state.activePanelId),
    });
  }
});

/** UI density (appearance.density); CSS lives in index.css [data-density]. */
export type Density = 'compact' | 'comfortable' | 'spacious';

export const WALLPAPER_KEYS = [
  'appearance.wallpaper',
  'appearance.wallpaperCustom',
  'appearance.wallpaperFit',
  'appearance.wallpaperPosition',
  'appearance.wallpaperOpacity',
  'appearance.wallpaperBlur',
  'appearance.wallpaperScrim',
] as const;

export { applySettings } from '@/lib/apply-settings';
export { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
export { getSettingsValues } from '@/lib/get-settings-values';
export { subscribeSettings } from '@/lib/subscribe-settings';
export { updateSettingsValues } from '@/lib/update-settings-values';
export { useSetting } from '@/lib/use-setting';
