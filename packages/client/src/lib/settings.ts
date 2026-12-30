/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell extraction enabling diagram components move). Import from
 * '@dockflow/lib/settings' in new code. Side effects register the
 * client shell host (app store + i18n) the lib engine runs against. */
import '../store/register-shell-host';
import { registerShellHost } from '@dockflow/lib/shell-host/register-shell-host';
import i18n, { ensureLanguage } from '@/i18n';
import { resolveAccentPreset } from '@/lib/accessibility/resolve-accent-preset';
import { resolveColourVisionPreset } from '@/lib/accessibility/resolve-colour-vision-preset';
import { resolveFontSize } from '@/lib/accessibility/resolve-font-size';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { resolveAccountLocale } from '@/lib/date-time/resolve-account-locale';
import { resolveTimeZone } from '@/lib/date-time/resolve-time-zone';
import { seedAccountLocaleSettings } from '@/lib/date-time/seed-account-locale-settings';
import { setAccountLocale } from '@/lib/date-time/set-account-locale';
import { regionDensityKey } from '@/lib/density/region-density-key';
import { DENSITY_REGIONS, resolveRegionDensity } from '@/lib/density/resolve-region-density';
import { DENSITY_SURFACES, resolveSurfaceDensity } from '@/lib/density/resolve-surface-density';
import { resolveTouchMode } from '@/lib/density/resolve-touch-mode';
import { surfaceDensityKey } from '@/lib/density/surface-density-key';
import { setBindingOverrides, setWhenClauseOverrides } from '@/lib/keybindings';
import { loadLanguagePacks } from '@/lib/language-pack/load-language-packs';
import { resolvePackDirection } from '@/lib/language-pack/resolve-pack-direction';
import { setIcuMissingValue } from '@/lib/language-pack/set-icu-missing-value';
import { resolveLayoutDirection } from '@/lib/layout-direction/resolve-layout-direction';
import { migratePinnedPanels } from '@/lib/migrate-pinned-panels';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import {
  defaultValues,
  HIGHLIGHT_STYLES,
  type HighlightStyle,
  LEGACY_TAB_HIGHLIGHT,
  mergeWithDefaults,
  type SettingsValues,
  saveLocalSettings,
  TAB_STYLES,
  type TabStyle,
} from '@/lib/settings-values';

export {
  defaultValues,
  loadLocalSettings,
  mergeWithDefaults,
  type SettingField,
  type SettingSection,
  type SettingsValues,
  saveLocalSettings,
} from '@/lib/settings-values';

import { resolveNotificationPreferences } from '@/lib/notification-preferences/resolve-notification-preferences';
import { setNotificationPreferences } from '@/lib/notification-preferences/set-notification-preferences';
import { resolveOsNotificationPreferences } from '@/lib/os-notifications/resolve-os-notification-preferences';
import { setOsNotificationPreferences } from '@/lib/os-notifications/set-os-notification-preferences';
import { resolveOmnibarBackdrop } from '@/lib/palette/resolve-omnibar-backdrop';
import { recordSettingsHistory } from '@/lib/settings-history/record-settings-history';
import {
  defaultShellLayout,
  parseShellLayout,
  SHELL_REGION_VISIBILITY_KEYS,
  SHELL_REGIONS,
  type ShellRegionId,
  withShellRegionVisibility,
} from '@/lib/shell-layout';
import { resolveSoundPreferences } from '@/lib/sound-cues/resolve-sound-preferences';
import { setSoundPreferences } from '@/lib/sound-cues/set-sound-preferences';
import { resolveTabBarVisibility } from '@/lib/tab-bar-visibility/resolve-tab-bar-visibility';
import { resolveTabHeight, resolveTabSizing } from '@/lib/tab-sizing';
import { applyThemeOverrides, parseThemeOverrides } from '@/lib/theme';
import { nextScheduleSwitchMs } from '@/lib/theme-schedule/next-schedule-switch-ms';
import { resolveScheduledTheme } from '@/lib/theme-schedule/resolve-scheduled-theme';
import {
  ensureAllBuiltinProfiles,
  parseProfileState,
  resolveThemedValues,
} from '@/lib/theme-stack';
import { resolveToastPosition } from '@/lib/toast/resolve-toast-position';
import { resolveTransientMotion } from '@/lib/transient-motion';
import { resolveUiScale } from '@/lib/ui-scale/resolve-ui-scale';
import { resolveWallpaperVars } from '@/lib/wallpaper/resolve-wallpaper-vars';
import { formatWindowTitle } from '@/lib/workbench-options/format-window-title';
import { hotExitPromptsOnLeave } from '@/lib/workbench-options/hot-exit-prompts-on-leave';
import { preferredThemeMode } from '@/lib/workbench-options/preferred-theme-mode';
import { resolveAutoForwardPorts } from '@/lib/workbench-options/resolve-auto-forward-ports';
import { resolveDebugOpenDebug } from '@/lib/workbench-options/resolve-debug-open-debug';
import { resolveDebugToolBarLocation } from '@/lib/workbench-options/resolve-debug-tool-bar-location';
import { resolveEditorActionsLocation } from '@/lib/workbench-options/resolve-editor-actions-location';
import { resolveExtensionsAutoUpdate } from '@/lib/workbench-options/resolve-extensions-auto-update';
import { resolveHotExit } from '@/lib/workbench-options/resolve-hot-exit';
import { resolveIgnoreRecommendations } from '@/lib/workbench-options/resolve-ignore-recommendations';
import { resolveInlineAgentEnabled } from '@/lib/workbench-options/resolve-inline-agent-enabled';
import { resolveOpenRepositoryInParentFolders } from '@/lib/workbench-options/resolve-open-repository-in-parent-folders';
import { resolvePanelAlignment } from '@/lib/workbench-options/resolve-panel-alignment';
import { resolvePreferredThemeName } from '@/lib/workbench-options/resolve-preferred-theme-name';
import { resolveShowTabs } from '@/lib/workbench-options/resolve-show-tabs';
import { resolveSimpleDialogEnable } from '@/lib/workbench-options/resolve-simple-dialog-enable';
import { resolveTelemetryLevel } from '@/lib/workbench-options/resolve-telemetry-level';
import { resolveTerminalTabsEnabled } from '@/lib/workbench-options/resolve-terminal-tabs-enabled';
import { resolveUpdateChannel } from '@/lib/workbench-options/resolve-update-channel';
import { resolveWalkthroughsOpenOnInstall } from '@/lib/workbench-options/resolve-walkthroughs-open-on-install';
import { resolveWorkbenchOptions } from '@/lib/workbench-options/resolve-workbench-options';
import { resolveWorkspaceTrustEnabled } from '@/lib/workbench-options/resolve-workspace-trust-enabled';
import {
  activeFilePathFromPanelId,
  type OmnibarLocation,
  type TabDisplay,
  useAppStore,
} from '@/store/app-store';

/**
 * Dynamic settings: the form schema lives in `settings.yaml` at the project
 * root and is rendered by the Settings panel. Values are a flat key/value
 * record persisted in localStorage AND per-account in Postgres
 * (`user_settings` table via the `settings` tRPC router). Settings are
 * scoped per profile: the record holds the active profile's live values
 * plus every profile's snapshot inside `appearance.profileState`
 * (.agents/notes/plans/settings-per-profile.md).
 */

// --- reactive current values -------------------------------------------------
// Components read live settings via useSetting(); applySettings() is the
// single entry point that updates the snapshot, the DOM, and the app store.

let currentValues: SettingsValues = defaultValues();
const settingsListeners = new Set<() => void>();
function emitSettings() {
  for (const listener of settingsListeners) listener();
}

export function getSettingsValues(): SettingsValues {
  return currentValues;
}

export function subscribeSettings(listener: () => void): () => void {
  settingsListeners.add(listener);
  return () => settingsListeners.delete(listener);
}

/**
 * Live value of one setting. Snapshot is the value itself, so
 * useSyncExternalStore only re-renders when THIS key changes (Object.is) —
 * previously a global version counter re-rendered every subscriber in the
 * shell on any settings write.
 */
export function useSetting<T = unknown>(key: string): T {
  return useSyncExternalStore(
    subscribeSettings,
    () => currentValues[key] as T,
    () => currentValues[key] as T,
  );
}

let systemThemeQuery: MediaQueryList | null = null;
let themeScheduleTimer: ReturnType<typeof setTimeout> | null = null;

// window.title: re-expand the template when the active editor changes
// (applySettings covers template changes; this covers tab switches).
let lastTitlePanelId: string | null = null;
useAppStore.subscribe((state) => {
  if (state.activePanelId === lastTitlePanelId) return;
  lastTitlePanelId = state.activePanelId;
  const template = currentValues['window.title'];
  if (typeof template === 'string' && template.trim()) {
    document.title = formatWindowTitle(template, {
      activeFilePath: activeFilePathFromPanelId(state.activePanelId),
    });
  }
});

export * from '@dockflow/lib/settings';
