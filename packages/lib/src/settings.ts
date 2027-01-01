import { useSyncExternalStore } from 'react';
import { resolveAccentPreset } from './accessibility/resolve-accent-preset';
import { resolveColourVisionPreset } from './accessibility/resolve-colour-vision-preset';
import { resolveFontSize } from './accessibility/resolve-font-size';
import { fireAndForget } from './caught-error/fire-and-forget';
import { setAccountLocale } from './date-time/account-locale';
import { resolveAccountLocale } from './date-time/resolve-account-locale';
import { resolveTimeZone } from './date-time/resolve-time-zone';
import { seedAccountLocaleSettings } from './date-time/seed-account-locale-settings';
import {
  DENSITY_REGIONS,
  regionDensityKey,
  resolveRegionDensity,
} from './density/resolve-region-density';
import {
  DENSITY_SURFACES,
  resolveSurfaceDensity,
  surfaceDensityKey,
} from './density/resolve-surface-density';
import { resolveTouchMode } from './density/resolve-touch-mode';
import { setBindingOverrides, setWhenClauseOverrides } from './keybindings';
import { setIcuMissingValue } from './language-pack/format-pack-message';
import { loadLanguagePacks } from './language-pack/language-pack-registry';
import { applyHtmlDirection } from './layout-direction/apply-html-direction';
import { migratePinnedPanels } from './migrate-pinned-panels';
import { migrateSettingKeys } from './migrate-setting-keys';
import type { SettingKey } from './settings-defaults';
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
} from './settings-values';

export type { SettingKey } from './settings-defaults';
export {
  defaultValues,
  loadLocalSettings,
  mergeWithDefaults,
  type SettingField,
  type SettingSection,
  type SettingsValues,
  saveLocalSettings,
} from './settings-values';

import { setNotificationPreferences } from './notification-preferences/notification-gate';
import { resolveNotificationPreferences } from './notification-preferences/resolve-notification-preferences';
import { setOsNotificationPreferences } from './os-notifications/os-notification-gate';
import { resolveOsNotificationPreferences } from './os-notifications/resolve-os-notification-preferences';
import { resolveCommandPalettePlacement } from './palette/resolve-command-palette-placement';
import { resolveOmnibarBackdrop } from './palette/resolve-omnibar-backdrop';
import { resolveSurfaceColorVars } from './resolve-surface-color-vars';
import { reconcileSettingsValues } from './settings/reconcile-settings-values';
import { recordSettingsHistory } from './settings-history/settings-history-store';
import { getShellHost } from './shell-host/get-shell-host';
import { onShellHostRegistered } from './shell-host/on-shell-host-registered';
import type { OmnibarLocation, TabDisplay } from './shell-host/shell-host-types';
import {
  defaultShellLayout,
  parseShellLayout,
  SHELL_REGION_VISIBILITY_KEYS,
  SHELL_REGIONS,
  type ShellRegionId,
  withShellRegionVisibility,
} from './shell-layout';
import { resolveSoundPreferences } from './sound-cues/resolve-sound-preferences';
import { setSoundPreferences } from './sound-cues/set-sound-preferences';
import { resolveTabBarVisibility } from './tab-bar-visibility/resolve-tab-bar-visibility';
import { resolveTabHeight, resolveTabSizing } from './tab-sizing';
import { applyThemeOverrides, parseThemeOverrides } from './theme';
import { nextScheduleSwitchMs } from './theme-schedule/next-schedule-switch-ms';
import { resolveScheduledTheme } from './theme-schedule/resolve-scheduled-theme';
import {
  ensureAllBuiltinProfiles,
  ensureStackProfiles,
  parseProfileState,
  profileStackApplied,
  resolveThemedValues,
} from './theme-stack';
import { resolveToastPosition } from './toast/resolve-toast-position';
import { resolveTransientMotion } from './transient-motion';
import { resolveUiScale } from './ui-scale/resolve-ui-scale';
import { resolveWallpaperVars } from './wallpaper/resolve-wallpaper-vars';
import { formatWindowTitle } from './workbench-options/format-window-title';
import {
  hotExitPromptsOnLeave,
  preferredThemeMode,
  resolveEditorActionsLocation,
  resolveHotExit,
  resolvePanelAlignment,
  resolvePreferredThemeName,
  resolveTerminalTabsEnabled,
} from './workbench-options/resolve-settings-batch3';
import {
  resolveExtensionsAutoUpdate,
  resolveIgnoreRecommendations,
  resolveTelemetryLevel,
  resolveUpdateChannel,
  resolveWalkthroughsOpenOnInstall,
} from './workbench-options/resolve-settings-batch4';
import {
  resolveAutoForwardPorts,
  resolveDebugOpenDebug,
  resolveDebugToolBarLocation,
  resolveInlineAgentEnabled,
  resolveOpenRepositoryInParentFolders,
  resolveSimpleDialogEnable,
  resolveWorkspaceTrustEnabled,
} from './workbench-options/resolve-settings-batch5';
import { resolveShowTabs } from './workbench-options/resolve-show-tabs';
import { resolveWorkbenchOptions } from './workbench-options/resolve-workbench-options';

/**
 * Dynamic settings: the form schema lives in `settings.yaml` at the project
 * root and is rendered by the Settings panel. Values are a flat key/value
 * record persisted in localStorage AND per-account in Postgres
 * (`user_settings` table via the `settings` tRPC router). Settings are
 * scoped per profile: the record holds the active profile's live values
 * plus every profile's snapshot inside `appearance.profileState`
 * (.agents/requirements/settings-per-profile.md).
 */

// --- reactive current values -------------------------------------------------
// Components read live settings via useSetting(); applySettings() is the
// single entry point that updates the snapshot, the DOM, and the app store.

let currentValues: SettingsValues = defaultValues();
// True once an apply has run its side effects: a later apply whose
// merged record is unchanged must not notify subscribers again (see
// reconcileSettingsValues), but the first apply always notifies so
// subscribers mounted against defaults pick up the loaded record.
let hasAppliedSettings = false;
// Monotonic apply generation: async profile-layer loads re-apply the
// values captured when they started, so a stale capture must never
// overwrite a newer apply (a layout/settings edit made while layers
// loaded reverted on its own when the load landed).
let applyGeneration = 0;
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
export function useSetting<T = unknown>(key: SettingKey): T {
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
let titleSubscriptionInstalled = false;
onShellHostRegistered((host) => {
  if (titleSubscriptionInstalled) return;
  titleSubscriptionInstalled = true;
  host.subscribeActivePanel((activePanelId) => {
    if (activePanelId === lastTitlePanelId) return;
    lastTitlePanelId = activePanelId;
    const template = currentValues['window.title'];
    if (typeof template === 'string' && template.trim()) {
      document.title = formatWindowTitle(template, {
        activeFilePath: host.activeFilePath(activePanelId),
      });
    }
  });
});

/** UI density (appearance.density); CSS lives in index.css [data-density]. */
export type Density = 'compact' | 'comfortable' | 'spacious';

/** Sanitised accent colour, or null when unset/invalid (theme defaults).
 * A colour-blind-safe preset (appearance.accentPreset) wins over the
 * custom colour so the choice survives profile accent changes. */
function validAccent(values: SettingsValues): string | null {
  const preset = resolveAccentPreset(values['appearance.accentPreset']);
  if (preset) return preset;
  const accent = values['appearance.accentColor'];
  return typeof accent === 'string' && accent && accent.length <= 64 && !/[;{}<>]/.test(accent)
    ? accent
    : null;
}

const WALLPAPER_KEYS = [
  'appearance.wallpaper',
  'appearance.wallpaperCustom',
  'appearance.wallpaperColor',
  'appearance.wallpaperOnEmptyArea',
  'appearance.wallpaperFit',
  'appearance.wallpaperPosition',
  'appearance.wallpaperOpacity',
  'appearance.wallpaperBlur',
  'appearance.wallpaperScrim',
] as const;

/**
 * Wallpaper (appearance.wallpaper*): derived --window-backdrop-* vars
 * on <html>, applied after theme overrides; a variable the theme
 * itself sets for this mode is never overwritten, so explicit
 * theme-editor/profile values win per variable (same precedence as
 * the accent derivation). A patch omitting a wallpaper key keeps the
 * live value for that key, like density/accent above.
 */
function applyWallpaper(
  values: SettingsValues,
  merged: SettingsValues,
  previousValues: SettingsValues,
  mode: 'dark' | 'light',
): void {
  const effective: SettingsValues = {};
  for (const key of WALLPAPER_KEYS) {
    effective[key] = key in values ? merged[key] : previousValues[key];
  }
  const { active, vars } = resolveWallpaperVars(effective);
  const themeOverrides = parseThemeOverrides(values['appearance.themeVars'])[mode];
  for (const [name, value] of Object.entries(vars)) {
    if (!(name in themeOverrides)) {
      document.documentElement.style.setProperty(name, value);
    }
  }
  document.documentElement.dataset.wallpaper = active ? 'on' : 'off';
  document.documentElement.dataset.wallpaperEmptyArea =
    effective['appearance.wallpaperOnEmptyArea'] === false ? 'off' : 'on';
}

let hotExitGuardInstalled = false;
/** files.hotExit=off: prompt before leaving with dirty editors. */
function ensureHotExitGuard(): void {
  if (hotExitGuardInstalled || typeof window === 'undefined') return;
  hotExitGuardInstalled = true;
  window.addEventListener('beforeunload', (event) => {
    const dirty = getShellHost().dirtyFileCount();
    if (hotExitPromptsOnLeave(currentValues['files.hotExit'], dirty)) {
      event.preventDefault();
    }
  });
}

/** Apply every setting that has real app behaviour. */
export function applySettings(unmigratedValues: SettingsValues): void {
  const generation = ++applyGeneration;
  const migrated = migrateSettingKeys(unmigratedValues);
  // Locale/region/timezone are account settings seeded from the
  // browser (anyone programme): unset keys take this device's values
  // and ride the next account sync as explicit settings.
  const localeSeed =
    typeof navigator === 'undefined'
      ? {}
      : seedAccountLocaleSettings(migrated, {
          languages: navigator.languages,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
  const rawValues = { ...migrated, ...localeSeed };
  // Theme stack resolution: defaults -> stack layers -> user overrides
  // (diff vs the stack base). Everything below reads the effective values.
  const profileState = parseProfileState(rawValues['appearance.profileState']);
  // Lazy built-in profile layers: the active stack's own documents load
  // first and re-resolve the moment they land, so a seeded/switched
  // profile renders as itself without waiting on every built-in; the
  // all-built-ins pass follows for snapshot repair. A failed load is
  // surfaced, never an unhandled rejection or a silent wrong profile.
  // Re-apply only when this capture is still the latest apply: a
  // newer apply kicked its own load and re-applies its own (newer)
  // values when it lands, so skipping the stale capture loses
  // nothing and never rolls a live layout/settings edit back.
  fireAndForget(
    'load active profile stack',
    ensureStackProfiles(profileState).then((loaded) => {
      if (loaded && generation === applyGeneration) applySettings(rawValues);
    }),
  );
  fireAndForget(
    'load builtin profiles',
    ensureAllBuiltinProfiles().then((loaded) => {
      if (loaded && generation === applyGeneration) applySettings(rawValues);
    }),
  );
  const values = resolveThemedValues(rawValues, profileState);
  // Applied-profile stamp: which profile this apply resolved, and
  // whether its whole stack was loaded for it. Capture tooling waits
  // on both instead of screenshotting the pre-load default render.
  if (typeof document !== 'undefined') {
    if (profileState.activeProfileId) {
      document.documentElement.dataset.activeProfile = profileState.activeProfileId;
    } else {
      delete document.documentElement.dataset.activeProfile;
    }
    document.documentElement.dataset.profileApplied = String(profileStackApplied(profileState));
  }
  const mergedDraft = mergeWithDefaults(values);
  // A patch that doesn't mention the shell layout (e.g. Settings form state
  // captured before an edit) must not wipe a stored layout.
  if (!('general.shellLayout' in values) && 'general.shellLayout' in currentValues) {
    mergedDraft['general.shellLayout'] = currentValues['general.shellLayout'];
  }
  // Same for the declarative layout document.
  if (!('general.declarativeLayout' in values) && 'general.declarativeLayout' in currentValues) {
    mergedDraft['general.declarativeLayout'] = currentValues['general.declarativeLayout'];
  }
  // Same for the sidebar section view: a patch that doesn't mention it
  // (e.g. Settings form state captured before a switch) must not reset
  // the lower sidebar section back to Files.
  if (!('general.sidebarSection' in values) && 'general.sidebarSection' in currentValues) {
    mergedDraft['general.sidebarSection'] = currentValues['general.sidebarSection'];
  }
  // Snapshot before overwriting: patches that omit density/tabStyle/accent
  // must keep the live choice, not fall back to schema defaults.
  const previousValues = currentValues;
  // Identity-stable record: unchanged object values keep their previous
  // reference, and an unchanged re-apply (mount + account effects,
  // async profile re-apply, second-context sync apply) does not notify
  // subscribers — effect deps on object settings must not churn when
  // nothing changed (maximum-update-depth cascade in a restored
  // many-panel layout).
  const { values: merged, unchanged: settingsUnchanged } = reconcileSettingsValues(
    previousValues,
    mergedDraft,
  );
  const notifySettings = !settingsUnchanged || !hasAppliedSettings;
  hasAppliedSettings = true;
  currentValues = merged;
  // Notification preferences + quiet hours (UX phase 23): the toast
  // gate reads these live from the same merged record.
  setNotificationPreferences(resolveNotificationPreferences(merged));
  // Sound cues (UX phase 24): same merged record, opt-in, quiet
  // hours carried over so cues honour the silent window too.
  setSoundPreferences(resolveSoundPreferences(merged));
  // OS notifications (UX phase 25): opt-in, only-when-away by
  // default, quiet hours carried over like sound.
  setOsNotificationPreferences(resolveOsNotificationPreferences(merged));
  const store = getShellHost();

  setIcuMissingValue(merged['general.icuMissingValue']);
  setAccountLocale({
    locale: resolveAccountLocale(
      merged['general.language'],
      merged['general.region'],
      typeof navigator === 'undefined' ? [] : navigator.languages,
    ),
    timeZone: resolveTimeZone(merged['general.timeZone']),
  });
  const language = values['general.language'];
  if (typeof language === 'string' && language && store.language() !== language) {
    fireAndForget('load language pack', store.ensureLanguage(language));
  }
  // Mirrored chrome (UX §19): html dir follows the layout-direction
  // setting, auto = the interface locale's script direction.
  if (typeof document !== 'undefined') {
    const activeLanguage =
      typeof language === 'string' && language ? language : (store.language() ?? 'en');
    applyHtmlDirection(
      document.documentElement,
      activeLanguage,
      loadLanguagePacks(),
      merged['general.layoutDirection'],
    );
  }

  // Theme: dark / light / system (resolved into the store + document class).
  const workbench = resolveWorkbenchOptions(merged);
  const theme = values['appearance.theme'];
  const resolveTheme = (): 'dark' | 'light' => {
    if (theme === 'light') return 'light';
    if (theme === 'scheduled') {
      return resolveScheduledTheme(
        merged['appearance.themeScheduleLightAt'],
        merged['appearance.themeScheduleDarkAt'],
        new Date(),
      );
    }
    if (theme !== 'system') return 'dark';
    const systemMode = window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';
    const preferred = resolvePreferredThemeName(
      merged[
        systemMode === 'dark'
          ? 'workbench.preferredDarkColorTheme'
          : 'workbench.preferredLightColorTheme'
      ],
      systemMode,
    );
    document.documentElement.dataset.preferredColorTheme = preferred;
    return preferredThemeMode(preferred, systemMode);
  };
  const resolved = resolveTheme();
  store.setResolvedTheme(resolved);
  // Mode class on <html> so inline theme-var overrides win over .light rules.
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.classList.toggle('light', resolved === 'light');
  if (theme === 'system') {
    if (!systemThemeQuery) {
      systemThemeQuery = window.matchMedia('(prefers-color-scheme: light)');
      systemThemeQuery.addEventListener('change', () => {
        if (currentValues['appearance.theme'] === 'system') {
          const next = resolveTheme();
          getShellHost().setResolvedTheme(next);
          document.documentElement.classList.toggle('dark', next === 'dark');
          document.documentElement.classList.toggle('light', next === 'light');
          applyThemeOverrides(
            parseThemeOverrides(currentValues['appearance.themeVars']),
            next,
            validAccent(currentValues),
          );
          applyWallpaper(currentValues, currentValues, currentValues, next);
          emitSettings();
        }
      });
    }
  }

  // Scheduled theme: one timer for the exact next boundary (no
  // polling); re-armed on every settings apply, cleared when the
  // theme leaves Scheduled. The boundary re-apply reads the live
  // values, so edited times take effect from the next switch.
  if (themeScheduleTimer) clearTimeout(themeScheduleTimer);
  themeScheduleTimer = null;
  if (theme === 'scheduled') {
    const lightAt = merged['appearance.themeScheduleLightAt'];
    const darkAt = merged['appearance.themeScheduleDarkAt'];
    themeScheduleTimer = setTimeout(
      () => {
        if (currentValues['appearance.theme'] !== 'scheduled') return;
        const next = resolveScheduledTheme(
          currentValues['appearance.themeScheduleLightAt'],
          currentValues['appearance.themeScheduleDarkAt'],
          new Date(),
        );
        getShellHost().setResolvedTheme(next);
        document.documentElement.classList.toggle('dark', next === 'dark');
        document.documentElement.classList.toggle('light', next === 'light');
        applyThemeOverrides(
          parseThemeOverrides(currentValues['appearance.themeVars']),
          next,
          validAccent(currentValues),
        );
        applyWallpaper(currentValues, currentValues, currentValues, next);
        emitSettings();
        // Re-arm for the following boundary.
        applySettings(currentValues);
      },
      nextScheduleSwitchMs(lightAt, darkAt, new Date()) + 50,
    );
  }

  // Accent colour: derived theme vars are applied together with the theme
  // overrides at the end of this function (explicit theme-editor overrides
  // win per-variable; see applyThemeOverrides in lib/theme.ts). A patch
  // that doesn't mention the accent keeps the current one.
  const accent =
    'appearance.accentColor' in values || 'appearance.accentPreset' in values
      ? validAccent(values)
      : validAccent(previousValues);
  document.documentElement.dataset.accent = accent ? 'on' : 'off';

  const floatingCorners = values['appearance.floatingCorners'];
  document.documentElement.dataset.floatingCorners =
    floatingCorners === 'straight' ? 'straight' : 'rounded';

  // Density + tab shape + highlight style are pure CSS (index.css) keyed
  // off these dataset attributes, so changing them live-applies with no
  // re-render. Unknown / missing values fall back to the defaults
  // (comfortable / pill / fill); a patch that doesn't mention them keeps
  // the current choice. 'default' is an accepted density alias for
  // 'comfortable'. Tab/highlight read from `merged` so the legacy
  // tabStyle migration in mergeWithDefaults applies here too.
  const densityRaw =
    'appearance.density' in values
      ? values['appearance.density']
      : previousValues['appearance.density'];
  const density: Density =
    densityRaw === 'compact' || densityRaw === 'spacious' ? densityRaw : 'comfortable';
  document.documentElement.dataset.density = density;
  // Per-surface density (§J): each surface class may override the global
  // preset; `inherit` leaves the global bundle in charge. CSS surface
  // blocks in index.css sit after the global density blocks, so an
  // explicit surface wins for its var subset only. Touch mode is the
  // same shape: one attribute raising --min-target-size and the shell
  // spacing multiplier in CSS. Patches omitting these keys keep the
  // live choice, like density above.
  for (const surface of DENSITY_SURFACES) {
    const key = surfaceDensityKey(surface);
    const raw = key in values ? values[key] : previousValues[key];
    const attr = `density${(surface[0] ?? '').toUpperCase()}${surface.slice(1)}`;
    document.documentElement.dataset[attr] = resolveSurfaceDensity(raw);
  }
  // Per-region density (§B): same shape, scoped in CSS to each shell
  // region's container so e.g. a compact sidebar can sit beside a
  // comfortable main area. Region blocks sit after the surface blocks,
  // so an explicit region wins inside its region only.
  for (const region of DENSITY_REGIONS) {
    const key = regionDensityKey(region);
    const raw = key in values ? values[key] : previousValues[key];
    const attr = `densityRegion${(region[0] ?? '').toUpperCase()}${region.slice(1)}`;
    document.documentElement.dataset[attr] = resolveRegionDensity(raw);
  }
  const touchRaw =
    'appearance.touchMode' in values
      ? values['appearance.touchMode']
      : previousValues['appearance.touchMode'];
  document.documentElement.dataset.touchMode = resolveTouchMode(touchRaw);
  const motionRaw =
    'appearance.motion' in values
      ? values['appearance.motion']
      : previousValues['appearance.motion'];
  document.documentElement.dataset.motion =
    motionRaw === 'full' || motionRaw === 'reduced' || motionRaw === 'off' ? motionRaw : 'system';
  // Material preset + accessibility switches are pure CSS (index.css)
  // keyed off these dataset attributes, like density/motion above.
  // Explicit --material-* theme-var values (inline on <html>) win over
  // the preset bundle; reduce-transparency / increase-contrast also
  // follow the OS media queries in CSS.
  const materialRaw =
    'appearance.material' in values
      ? values['appearance.material']
      : previousValues['appearance.material'];
  document.documentElement.dataset.material =
    materialRaw === 'acrylic' ||
    materialRaw === 'mica' ||
    materialRaw === 'vibrancy' ||
    materialRaw === 'liquid-glass'
      ? materialRaw
      : 'flat';
  const reduceTransparencyRaw =
    'appearance.reduceTransparency' in values
      ? values['appearance.reduceTransparency']
      : previousValues['appearance.reduceTransparency'];
  document.documentElement.dataset.reduceTransparency =
    reduceTransparencyRaw === true ? 'on' : 'off';
  const increaseContrastRaw =
    'appearance.increaseContrast' in values
      ? values['appearance.increaseContrast']
      : previousValues['appearance.increaseContrast'];
  document.documentElement.dataset.increaseContrast = increaseContrastRaw === true ? 'on' : 'off';
  const colourVisionRaw =
    'appearance.colourVisionSafe' in values
      ? values['appearance.colourVisionSafe']
      : previousValues['appearance.colourVisionSafe'];
  document.documentElement.dataset.colourVision = resolveColourVisionPreset(colourVisionRaw);

  const tabStyleRaw =
    'appearance.tabStyle' in values
      ? merged['appearance.tabStyle']
      : previousValues['appearance.tabStyle'];
  const tabStyle: TabStyle = TAB_STYLES.includes(tabStyleRaw as TabStyle)
    ? (tabStyleRaw as TabStyle)
    : 'pill';
  document.documentElement.dataset.tabStyle = tabStyle;
  const tabCloseRaw =
    'appearance.tabCloseVisibility' in values
      ? merged['appearance.tabCloseVisibility']
      : previousValues['appearance.tabCloseVisibility'];
  document.documentElement.dataset.tabClose =
    tabCloseRaw === 'hover' || tabCloseRaw === 'never' ? tabCloseRaw : 'always';
  const dropTargetRaw =
    'appearance.dropTargetStyle' in values
      ? merged['appearance.dropTargetStyle']
      : previousValues['appearance.dropTargetStyle'];
  document.documentElement.dataset.dropTargetStyle =
    dropTargetRaw === 'outline' || dropTargetRaw === 'fill' || dropTargetRaw === 'dashed'
      ? dropTargetRaw
      : 'outline-fill';
  const tabSizingRaw =
    'editor.tabSizing' in values ? merged['editor.tabSizing'] : previousValues['editor.tabSizing'];
  document.documentElement.dataset.tabSizing = resolveTabSizing(tabSizingRaw);
  const wrapTabsRaw =
    'editor.wrapTabs' in values ? merged['editor.wrapTabs'] : previousValues['editor.wrapTabs'];
  document.documentElement.dataset.wrapTabs = wrapTabsRaw === true ? 'on' : 'off';
  const showTabsRaw =
    'workbench.editor.showTabs' in values
      ? merged['workbench.editor.showTabs']
      : previousValues['workbench.editor.showTabs'];
  document.documentElement.dataset.showTabs = resolveShowTabs(showTabsRaw);
  const tabBarVisibilityRaw =
    'appearance.tabBarVisibility' in values
      ? merged['appearance.tabBarVisibility']
      : previousValues['appearance.tabBarVisibility'];
  document.documentElement.dataset.tabBarVisibility = resolveTabBarVisibility(tabBarVisibilityRaw);
  document.documentElement.dataset.panelAlignment = resolvePanelAlignment(
    merged['workbench.panel.alignment'],
  );
  document.documentElement.dataset.editorActionsLocation = resolveEditorActionsLocation(
    merged['workbench.editor.editorActionsLocation'],
  );
  document.documentElement.dataset.terminalTabs = resolveTerminalTabsEnabled(
    merged['terminal.integrated.tabs.enabled'],
  )
    ? 'on'
    : 'off';
  document.documentElement.dataset.hotExit = resolveHotExit(merged['files.hotExit']);
  ensureHotExitGuard();
  document.documentElement.dataset.walkthroughsOpenOnInstall = resolveWalkthroughsOpenOnInstall(
    merged['workbench.welcomePage.walkthroughs.openOnInstall'],
  )
    ? 'on'
    : 'off';
  document.documentElement.dataset.telemetryLevel = resolveTelemetryLevel(
    merged['telemetry.telemetryLevel'],
  );
  document.documentElement.dataset.updateChannel = resolveUpdateChannel(merged['update.channel']);
  document.documentElement.dataset.extensionsAutoUpdate = resolveExtensionsAutoUpdate(
    merged['extensions.autoUpdate'],
  );
  document.documentElement.dataset.extensionsIgnoreRecommendations = resolveIgnoreRecommendations(
    merged['extensions.ignoreRecommendations'],
  )
    ? 'on'
    : 'off';
  const tabHeightRaw =
    'editor.tabHeight' in values ? merged['editor.tabHeight'] : previousValues['editor.tabHeight'];
  document.documentElement.dataset.tabHeight = resolveTabHeight(tabHeightRaw);
  // Transient-layer motion tokens (STYLING-ENGINE §H): one choice per
  // layer, stamped for the index.css keyframe rules.
  for (const [key, dataset, fallback] of [
    ['appearance.menuMotion', 'menuMotion', 'fade-zoom'],
    ['appearance.dialogMotion', 'dialogMotion', 'fade-zoom'],
    ['appearance.panelMotion', 'panelMotion', 'fade-zoom'],
    ['appearance.toastMotion', 'toastMotion', 'slide'],
  ] as const) {
    const raw = key in values ? merged[key] : previousValues[key];
    document.documentElement.dataset[dataset] = resolveTransientMotion(raw, fallback);
  }
  const toastPositionRaw =
    'appearance.toastPosition' in values
      ? merged['appearance.toastPosition']
      : previousValues['appearance.toastPosition'];
  document.documentElement.dataset.toastPosition = resolveToastPosition(toastPositionRaw);
  const previewTabItalicRaw =
    'editor.previewTabItalic' in values
      ? merged['editor.previewTabItalic']
      : previousValues['editor.previewTabItalic'];
  document.documentElement.dataset.previewTabItalic = previewTabItalicRaw === false ? 'off' : 'on';
  // A legacy tabStyle in the patch also carries its migrated highlight
  // (merged), even when the patch itself has no highlightStyle key.
  const highlightStyleRaw =
    'appearance.highlightStyle' in values ||
    (typeof values['appearance.tabStyle'] === 'string' &&
      values['appearance.tabStyle'] in LEGACY_TAB_HIGHLIGHT)
      ? merged['appearance.highlightStyle']
      : previousValues['appearance.highlightStyle'];
  const highlightStyle: HighlightStyle = HIGHLIGHT_STYLES.includes(
    highlightStyleRaw as HighlightStyle,
  )
    ? (highlightStyleRaw as HighlightStyle)
    : 'fill';
  document.documentElement.dataset.highlightStyle = highlightStyle;
  // Keep the live snapshot in sync with what was applied (a patch that
  // omitted these keys must not leave schema defaults in currentValues).
  currentValues['appearance.tabStyle'] = tabStyle;
  currentValues['appearance.highlightStyle'] = highlightStyle;

  // Text scaling independent of zoom: fontSize, raised to the
  // fontSizeFloor minimum. A patch omitting either key keeps the live
  // value for that key.
  const fontSize = resolveFontSize(
    'appearance.fontSize' in values
      ? values['appearance.fontSize']
      : previousValues['appearance.fontSize'],
    'appearance.fontSizeFloor' in values
      ? values['appearance.fontSizeFloor']
      : previousValues['appearance.fontSizeFloor'],
  );
  document.documentElement.style.fontSize = `${fontSize}px`;
  document.documentElement.dataset.fontSize = String(fontSize);
  // UI zoom: CSS zoom scales px and rem alike (fontSize alone cannot),
  // and stays independent of the browser's own zoom. A patch that
  // doesn't mention it keeps the live scale.
  const uiScale = resolveUiScale(
    'appearance.uiScale' in values
      ? values['appearance.uiScale']
      : previousValues['appearance.uiScale'],
  );
  document.documentElement.style.setProperty('zoom', String(uiScale / 100));
  document.documentElement.dataset.uiScale = String(uiScale);
  currentValues['appearance.uiScale'] = uiScale;
  // workbench.fontAliasing: font smoothing for the whole shell.
  document.documentElement.style.setProperty(
    '-webkit-font-smoothing',
    workbench.fontAliasing === 'antialiased'
      ? 'antialiased'
      : workbench.fontAliasing === 'none'
        ? 'none'
        : 'auto',
  );
  document.documentElement.dataset.fontAliasing = workbench.fontAliasing;
  // workbench.viewAlwaysShowHeaderActions: hover-revealed view action
  // clusters stay visible (index.css rule over [data-view-header-actions]).
  const alwaysShowHeaderActionsRaw =
    'workbench.viewAlwaysShowHeaderActions' in values
      ? values['workbench.viewAlwaysShowHeaderActions']
      : previousValues['workbench.viewAlwaysShowHeaderActions'];
  document.documentElement.dataset.alwaysShowHeaderActions =
    alwaysShowHeaderActionsRaw === true ? 'on' : 'off';
  // Canonical VS Code keys (settings batch 5): resolved data-*
  // contract for surfaces that do not exist yet.
  document.documentElement.dataset.openRepositoryInParentFolders =
    resolveOpenRepositoryInParentFolders(merged['git.openRepositoryInParentFolders']);
  document.documentElement.dataset.debugToolBarLocation = resolveDebugToolBarLocation(
    merged['debug.toolBarLocation'],
  );
  document.documentElement.dataset.debugOpenDebug = resolveDebugOpenDebug(
    merged['debug.openDebug'],
  );
  document.documentElement.dataset.workspaceTrustEnabled = resolveWorkspaceTrustEnabled(
    merged['security.workspace.trust.enabled'],
  )
    ? 'on'
    : 'off';
  document.documentElement.dataset.autoForwardPorts = resolveAutoForwardPorts(
    merged['remote.autoForwardPorts'],
  )
    ? 'on'
    : 'off';
  document.documentElement.dataset.inlineAgentEnabled = resolveInlineAgentEnabled(
    merged['inlineAgent.enabled'],
  )
    ? 'on'
    : 'off';
  document.documentElement.dataset.simpleDialogEnable = resolveSimpleDialogEnable(
    merged['files.simpleDialog.enable'],
  )
    ? 'on'
    : 'off';
  const secondaryPanelLocation =
    'general.secondaryPanelLocation' in values
      ? values['general.secondaryPanelLocation']
      : previousValues['general.secondaryPanelLocation'];
  document.documentElement.dataset.secondaryPanelLocation =
    secondaryPanelLocation === 'top' ||
    secondaryPanelLocation === 'left' ||
    secondaryPanelLocation === 'right'
      ? secondaryPanelLocation
      : 'bottom';
  // window.title template (empty = stock title). Active-file changes
  // re-expand it via the store subscription below.
  document.title = formatWindowTitle(workbench.windowTitle, {
    activeFilePath: store.activeFilePath(store.activePanelId()),
  });
  // appearance.iconSize (px, 16 = stock) drives the base --icon-size
  // token; --icon-size-sm/--icon-size-lg derive from it unless a
  // profile/theme override pins either token (applied last).
  const iconSize = values['appearance.iconSize'];
  if (typeof iconSize === 'number' && iconSize >= 10 && iconSize <= 32) {
    document.documentElement.style.setProperty('--icon-size', `${iconSize / 16}rem`);
  }

  const omnibar = values['general.omnibarLocation'];
  // 'sidebar' was replaced by 'activity-bar' (the omnibar lives in the
  // pinned-apps surface, whichever placement that is).
  if (omnibar === 'sidebar') {
    store.setOmnibarLocation('activity-bar');
  } else if (
    omnibar === 'header' ||
    omnibar === 'statusbar' ||
    omnibar === 'activity-bar' ||
    omnibar === 'hidden' ||
    omnibar === 'floating'
  ) {
    store.setOmnibarLocation(omnibar as OmnibarLocation);
  }
  const tabDisplay = values['appearance.tabDisplay'];
  if (tabDisplay === 'icon' || tabDisplay === 'icon-text' || tabDisplay === 'text') {
    store.setTabDisplay(tabDisplay as TabDisplay);
  }
  const pinned = values['general.pinnedPanels'];
  if (Array.isArray(pinned) && pinned.every((entry) => typeof entry === 'string')) {
    store.setPinnedPanels(migratePinnedPanels(pinned));
  }
  // Omnibar/command-palette backdrop: theme style (default) follows the
  // shared --overlay-blur token; explicit styles resolve as configured.
  const backdrop = resolveOmnibarBackdrop({
    style: values['general.omnibarBackdropStyle'],
    blur: values['general.omnibarBackdropBlur'],
    color: values['general.omnibarBackdropColor'],
    opacity: values['general.omnibarBackdropOpacity'],
  });
  document.documentElement.style.setProperty('--omnibar-backdrop', backdrop.background);
  document.documentElement.style.setProperty('--omnibar-backdrop-filter', backdrop.filter);
  document.documentElement.dataset.commandPalettePlacement = resolveCommandPalettePlacement(
    values['general.commandPalettePlacement'],
  );

  // Parametric theme overrides apply last (win over accent colour).
  const themeOverrides = parseThemeOverrides(values['appearance.themeVars']);
  applyThemeOverrides(themeOverrides, resolved, accent);
  // Editor/terminal colour settings pin their surface; empty follows
  // the app theme (the variables' var() chain defaults).
  for (const [variable, value] of Object.entries(
    resolveSurfaceColorVars(values, themeOverrides[resolved]),
  )) {
    if (value === null) document.documentElement.style.removeProperty(variable);
    else document.documentElement.style.setProperty(variable, value);
  }
  // applyThemeOverrides clears previously applied vars, which would drop
  // the iconSize-derived base token above; restore it unless the theme
  // itself overrides --icon-size. Pinned small/large tokens stay.
  if (
    typeof iconSize === 'number' &&
    iconSize >= 10 &&
    iconSize <= 32 &&
    !('--icon-size' in themeOverrides[resolved])
  ) {
    document.documentElement.style.setProperty('--icon-size', `${iconSize / 16}rem`);
  }
  // Wallpaper backdrop vars derive from appearance.wallpaper* and
  // apply after theme overrides (explicit theme vars win per name).
  applyWallpaper(values, merged, previousValues, resolved);
  // Shell layout: stored config wins; otherwise seed from location settings.
  // Identity-stable: an unchanged config keeps the previous object, so a
  // settings write never remounts the shell (deterministic instance ids
  // in shell-layout.ts make the seeded default stable too).
  const applyShellLayout = (config: ReturnType<typeof defaultShellLayout>, customized: boolean) => {
    const previous = store.shellLayoutState();
    if (
      previous !== null &&
      previous.customized === customized &&
      JSON.stringify(previous.config) === JSON.stringify(config)
    ) {
      return;
    }
    store.setShellLayout(config, customized);
  };
  // Explicit visibility choices (Settings switches / profile layers)
  // win over the stored layout's hiddenRegions; absent keys keep the
  // layout's own state, so older stored layouts are untouched.
  const regionVisibility: Partial<Record<ShellRegionId, boolean>> = {};
  for (const { id } of SHELL_REGIONS) {
    const choice = values[SHELL_REGION_VISIBILITY_KEYS[id]];
    if (typeof choice === 'boolean') regionVisibility[id] = choice;
  }
  const shellLayout = parseShellLayout(currentValues['general.shellLayout']);
  if (shellLayout) {
    applyShellLayout(withShellRegionVisibility(shellLayout, regionVisibility), true);
  } else {
    applyShellLayout(
      withShellRegionVisibility(
        defaultShellLayout({
          omnibarLocation:
            typeof values['general.omnibarLocation'] === 'string'
              ? values['general.omnibarLocation']
              : undefined,
          languageMenuLocation:
            typeof values['general.languageMenuLocation'] === 'string'
              ? values['general.languageMenuLocation']
              : undefined,
          settingsButtonLocation:
            typeof values['general.settingsButtonLocation'] === 'string'
              ? values['general.settingsButtonLocation']
              : undefined,
          secondaryPanelToggleLocation:
            typeof values['general.secondaryPanelToggleLocation'] === 'string'
              ? values['general.secondaryPanelToggleLocation']
              : undefined,
          secondarySidebarToggleLocation:
            typeof values['general.secondarySidebarToggleLocation'] === 'string'
              ? values['general.secondarySidebarToggleLocation']
              : undefined,
        }),
        regionVisibility,
      ),
      false,
    );
  }
  const overrides = values['keybindings.overrides'];
  if (overrides && typeof overrides === 'object') {
    setBindingOverrides(overrides as Record<string, string>);
  }
  const whenClauses = values['keybindings.whenClauses'];
  setWhenClauseOverrides(
    whenClauses && typeof whenClauses === 'object' ? (whenClauses as Record<string, string>) : {},
  );
  if (notifySettings) emitSettings();
}

/**
 * Patch settings values (pinned panels, keybindings, …): persist locally,
 * apply live, and notify subscribers — the shell syncs to the account.
 */
export function updateSettingsValues(patch: SettingsValues): SettingsValues {
  // The live shell layout is canonical in the store and persists on
  // a debounce (applyShellLayout): a settings write inside that
  // window must carry the live layout, not the record's older copy,
  // or the write reverts the layout edit on its own. An explicit
  // shellLayout in the patch (profile switch, layout persist) wins.
  const liveShell = getShellHost().shellLayoutState();
  const next = {
    ...currentValues,
    ...(liveShell?.customized && !('general.shellLayout' in patch)
      ? { 'general.shellLayout': liveShell.config }
      : {}),
    ...patch,
  };
  recordSettingsHistory(currentValues, next, 'app');
  saveLocalSettings(next, new Date().toISOString());
  applySettings(next);
  return next;
}

/** Whether destructive actions must ask first (general.confirmDestructive). */
export function confirmDestructiveEnabled(): boolean {
  return currentValues['general.confirmDestructive'] !== false;
}

/**
 * Whether extension custom editors may open matching files
 * (extensions.customEditors, PLAN 49); off falls back to the
 * default editor in vscode-extension-custom-editors resolution.
 */
export function extensionCustomEditorsEnabled(): boolean {
  return currentValues['extensions.customEditors'] !== false;
}
