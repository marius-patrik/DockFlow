import { resolveSurfaceColorVars } from '@dockflow/lib/resolve-surface-color-vars';
import { ensureStackProfiles, profileStackApplied } from '@dockflow/lib/theme-stack';
import { formatWindowTitle } from '@dockflow/lib/workbench-options/format-window-title';
import { resolveShowTabs } from '@dockflow/lib/workbench-options/resolve-show-tabs';
import { resolveWorkbenchOptions } from '@dockflow/lib/workbench-options/resolve-workbench-options';
import { hotExitPromptsOnLeave } from '@dockflow/plugin-preferences/functions/hot-exit-prompts-on-leave';
import { preferredThemeMode } from '@dockflow/plugin-preferences/functions/preferred-theme-mode';
import { resolveAutoForwardPorts } from '@dockflow/plugin-preferences/functions/resolve-auto-forward-ports';
import { resolveDebugOpenDebug } from '@dockflow/plugin-preferences/functions/resolve-debug-open-debug';
import { resolveDebugToolBarLocation } from '@dockflow/plugin-preferences/functions/resolve-debug-tool-bar-location';
import { resolveEditorActionsLocation } from '@dockflow/plugin-preferences/functions/resolve-editor-actions-location';
import { resolveExtensionsAutoUpdate } from '@dockflow/plugin-preferences/functions/resolve-extensions-auto-update';
import { resolveHotExit } from '@dockflow/plugin-preferences/functions/resolve-hot-exit';
import { resolveIgnoreRecommendations } from '@dockflow/plugin-preferences/functions/resolve-ignore-recommendations';
import { resolveInlineAgentEnabled } from '@dockflow/plugin-preferences/functions/resolve-inline-agent-enabled';
import { resolveOpenRepositoryInParentFolders } from '@dockflow/plugin-preferences/functions/resolve-open-repository-in-parent-folders';
import { resolvePanelAlignment } from '@dockflow/plugin-preferences/functions/resolve-panel-alignment';
import { resolvePreferredThemeName } from '@dockflow/plugin-preferences/functions/resolve-preferred-theme-name';
import { resolveSimpleDialogEnable } from '@dockflow/plugin-preferences/functions/resolve-simple-dialog-enable';
import { resolveTelemetryLevel } from '@dockflow/plugin-preferences/functions/resolve-telemetry-level';
import { resolveTerminalTabsEnabled } from '@dockflow/plugin-preferences/functions/resolve-terminal-tabs-enabled';
import { resolveUpdateChannel } from '@dockflow/plugin-preferences/functions/resolve-update-channel';
import { resolveWalkthroughsOpenOnInstall } from '@dockflow/plugin-preferences/functions/resolve-walkthroughs-open-on-install';
import { resolveWorkspaceTrustEnabled } from '@dockflow/plugin-preferences/functions/resolve-workspace-trust-enabled';
import i18n, { ensureLanguage } from '@/i18n';
import { resolveAccentPreset } from '@/lib/accessibility/resolve-accent-preset';
import { resolveColourVisionPreset } from '@/lib/accessibility/resolve-colour-vision-preset';
import { resolveFontSize } from '@/lib/accessibility/resolve-font-size';
import { applyThemeOverrides } from '@/lib/apply-theme-overrides';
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
import { loadLanguagePacks } from '@/lib/language-pack/load-language-packs';
import { resolvePackDirection } from '@/lib/language-pack/resolve-pack-direction';
import { setIcuMissingValue } from '@/lib/language-pack/set-icu-missing-value';
import { resolveLayoutDirection } from '@/lib/layout-direction/resolve-layout-direction';
import { mergeWithDefaults } from '@/lib/merge-with-defaults';
import { migratePinnedPanels } from '@/lib/migrate-pinned-panels';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { resolveNotificationPreferences } from '@/lib/notification-preferences/resolve-notification-preferences';
import { setNotificationPreferences } from '@/lib/notification-preferences/set-notification-preferences';
import { resolveOsNotificationPreferences } from '@/lib/os-notifications/resolve-os-notification-preferences';
import { setOsNotificationPreferences } from '@/lib/os-notifications/set-os-notification-preferences';
import { resolveOmnibarBackdrop } from '@/lib/palette/resolve-omnibar-backdrop';
import { parseThemeOverrides } from '@/lib/parse-theme-overrides';
import { resolveTabHeight } from '@/lib/resolve-tab-height';
import { resolveTabSizing } from '@/lib/resolve-tab-sizing';
import { resolveTransientMotion } from '@/lib/resolve-transient-motion';
import { setBindingOverrides } from '@/lib/set-binding-overrides';
import { setWhenClauseOverrides } from '@/lib/set-when-clause-overrides';
import {
  HIGHLIGHT_STYLES,
  type HighlightStyle,
  LEGACY_TAB_HIGHLIGHT,
  type SettingsValues,
  TAB_STYLES,
  type TabStyle,
} from '@/lib/settings-values';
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
import { nextScheduleSwitchMs } from '@/lib/theme-schedule/next-schedule-switch-ms';
import { resolveScheduledTheme } from '@/lib/theme-schedule/resolve-scheduled-theme';
import {
  ensureAllBuiltinProfiles,
  parseProfileState,
  resolveThemedValues,
} from '@/lib/theme-stack';
import { resolveToastPosition } from '@/lib/toast/resolve-toast-position';
import { resolveUiScale } from '@/lib/ui-scale/resolve-ui-scale';
import { resolveWallpaperVars } from '@/lib/wallpaper/resolve-wallpaper-vars';
import { activeFilePathFromPanelId } from '@/store/active-file-path-from-panel-id';
import { type OmnibarLocation, type TabDisplay, useAppStore } from '@/store/app-store';
import { type Density, settingsListeners, settingsState, WALLPAPER_KEYS } from './settings';

let systemThemeQuery: MediaQueryList | null = null;

let themeScheduleTimer: ReturnType<typeof setTimeout> | null = null;

let hotExitGuardInstalled = false;

function emitSettings() {
  for (const listener of settingsListeners) listener();
}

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
}

/** files.hotExit=off: prompt before leaving with dirty editors. */
function ensureHotExitGuard(): void {
  if (hotExitGuardInstalled || typeof window === 'undefined') return;
  hotExitGuardInstalled = true;
  window.addEventListener('beforeunload', (event) => {
    const dirty = Object.values(useAppStore.getState().dirtyFiles ?? {}).filter(Boolean).length;
    if (hotExitPromptsOnLeave(settingsState.currentValues['files.hotExit'], dirty)) {
      event.preventDefault();
    }
  });
}

/** Apply every setting that has real app behaviour. */
export function applySettings(unmigratedValues: SettingsValues): void {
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
  // Lazy built-in profile layers: stored live values carry the resolved
  // look until they arrive, then re-resolve against the real documents.
  void ensureStackProfiles(profileState)
    .then((loaded) => {
      if (loaded) applySettings(rawValues);
    })
    .catch((error: unknown) => {
      console.error('Failed to load stack profiles', error);
    });
  void ensureAllBuiltinProfiles()
    .then((loaded) => {
      if (loaded) applySettings(rawValues);
    })
    .catch((error: unknown) => {
      console.error('Failed to load built-in profiles', error);
    });
  const values = resolveThemedValues(rawValues, profileState);
  // Applied-profile stamp: capture tooling waits on both attributes
  // instead of screenshotting the pre-load default render.
  if (typeof document !== 'undefined') {
    if (profileState.activeProfileId) {
      document.documentElement.dataset.activeProfile = profileState.activeProfileId;
    } else {
      delete document.documentElement.dataset.activeProfile;
    }
    document.documentElement.dataset.profileApplied = String(profileStackApplied(profileState));
  }
  const merged = mergeWithDefaults(values);
  // A patch that doesn't mention the shell layout (e.g. Settings form state
  // captured before an edit) must not wipe a stored layout.
  if (!('general.shellLayout' in values) && 'general.shellLayout' in settingsState.currentValues) {
    merged['general.shellLayout'] = settingsState.currentValues['general.shellLayout'];
  }
  // Same for the declarative layout document.
  if (
    !('general.declarativeLayout' in values) &&
    'general.declarativeLayout' in settingsState.currentValues
  ) {
    merged['general.declarativeLayout'] = settingsState.currentValues['general.declarativeLayout'];
  }
  // Same for the sidebar section view: a patch that doesn't mention it
  // (e.g. Settings form state captured before a switch) must not reset
  // the lower sidebar section back to Files.
  if (
    !('general.sidebarSection' in values) &&
    'general.sidebarSection' in settingsState.currentValues
  ) {
    merged['general.sidebarSection'] = settingsState.currentValues['general.sidebarSection'];
  }
  // Snapshot before overwriting: patches that omit density/tabStyle/accent
  // must keep the live choice, not fall back to schema defaults.
  const previousValues = settingsState.currentValues;
  settingsState.currentValues = merged;
  // Notification preferences + quiet hours (UX phase 23): the toast
  // gate reads these live from the same merged record.
  setNotificationPreferences(resolveNotificationPreferences(merged));
  // Sound cues (UX phase 24): same merged record, opt-in, quiet
  // hours carried over so cues honour the silent window too.
  setSoundPreferences(resolveSoundPreferences(merged));
  // OS notifications (UX phase 25): opt-in, only-when-away by
  // default, quiet hours carried over like sound.
  setOsNotificationPreferences(resolveOsNotificationPreferences(merged));
  const store = useAppStore.getState();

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
  if (typeof language === 'string' && language && i18n.language !== language) {
    fireAndForget('load language pack', ensureLanguage(language));
  }
  // Mirrored chrome (UX §19): html dir follows the layout-direction
  // setting, auto = the interface locale's script direction.
  if (typeof document !== 'undefined') {
    const directionSetting = merged['general.layoutDirection'];
    if (directionSetting === 'ltr' || directionSetting === 'rtl') {
      document.documentElement.dataset.layoutDirectionOverride = directionSetting;
    } else {
      delete document.documentElement.dataset.layoutDirectionOverride;
    }
    const activeLanguage = typeof language === 'string' && language ? language : i18n.language;
    document.documentElement.dir = resolveLayoutDirection(
      directionSetting,
      activeLanguage,
      resolvePackDirection(loadLanguagePacks(), activeLanguage),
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
        if (settingsState.currentValues['appearance.theme'] === 'system') {
          const next = resolveTheme();
          useAppStore.getState().setResolvedTheme(next);
          document.documentElement.classList.toggle('dark', next === 'dark');
          document.documentElement.classList.toggle('light', next === 'light');
          applyThemeOverrides(
            parseThemeOverrides(settingsState.currentValues['appearance.themeVars']),
            next,
            validAccent(settingsState.currentValues),
          );
          applyWallpaper(
            settingsState.currentValues,
            settingsState.currentValues,
            settingsState.currentValues,
            next,
          );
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
        if (settingsState.currentValues['appearance.theme'] !== 'scheduled') return;
        const next = resolveScheduledTheme(
          settingsState.currentValues['appearance.themeScheduleLightAt'],
          settingsState.currentValues['appearance.themeScheduleDarkAt'],
          new Date(),
        );
        useAppStore.getState().setResolvedTheme(next);
        document.documentElement.classList.toggle('dark', next === 'dark');
        document.documentElement.classList.toggle('light', next === 'light');
        applyThemeOverrides(
          parseThemeOverrides(settingsState.currentValues['appearance.themeVars']),
          next,
          validAccent(settingsState.currentValues),
        );
        applyWallpaper(
          settingsState.currentValues,
          settingsState.currentValues,
          settingsState.currentValues,
          next,
        );
        emitSettings();
        // Re-arm for the following boundary.
        applySettings(settingsState.currentValues);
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
  // omitted these keys must not leave schema defaults in settingsState.currentValues).
  settingsState.currentValues['appearance.tabStyle'] = tabStyle;
  settingsState.currentValues['appearance.highlightStyle'] = highlightStyle;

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
  settingsState.currentValues['appearance.uiScale'] = uiScale;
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
    activeFilePath: activeFilePathFromPanelId(store.activePanelId),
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
    const previous = store.shellLayout;
    if (
      store.shellLayoutCustomized === customized &&
      JSON.stringify(previous) === JSON.stringify(config)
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
  const shellLayout = parseShellLayout(settingsState.currentValues['general.shellLayout']);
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
  emitSettings();
}
