import { useSyncExternalStore } from 'react';
import i18n, { ensureLanguage } from '@/i18n';
import { resolveAccentPreset } from '@/lib/accessibility/resolve-accent-preset';
import { resolveFontSize } from '@/lib/accessibility/resolve-font-size';
import { accountMirrorKey, currentAccountId } from '@/lib/account-epoch';
import type { SettingDanger } from '@/lib/dangerous-setting/setting-danger';
import {
  DENSITY_REGIONS,
  regionDensityKey,
  resolveRegionDensity,
} from '@/lib/density/resolve-region-density';
import {
  DENSITY_SURFACES,
  resolveSurfaceDensity,
  surfaceDensityKey,
} from '@/lib/density/resolve-surface-density';
import { setBindingOverrides, setWhenClauseOverrides } from '@/lib/keybindings';
import { migratePinnedPanels } from '@/lib/migrate-pinned-panels';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { setNotificationPreferences } from '@/lib/notification-preferences/notification-gate';
import { resolveNotificationPreferences } from '@/lib/notification-preferences/resolve-notification-preferences';
import { setOsNotificationPreferences } from '@/lib/os-notifications/os-notification-gate';
import { resolveOsNotificationPreferences } from '@/lib/os-notifications/resolve-os-notification-preferences';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import {
  defaultShellLayout,
  parseShellLayout,
  shellRegionForLocation,
  withShellElementLocation,
} from '@/lib/shell-layout';
import { resolveSoundPreferences } from '@/lib/sound-cues/resolve-sound-preferences';
import { setSoundPreferences } from '@/lib/sound-cues/sound-gate';
import { resolveTabHeight, resolveTabSizing } from '@/lib/tab-sizing';
import { applyThemeOverrides, parseThemeOverrides } from '@/lib/theme';
import {
  ensureStackProfiles,
  migrateLegacyProfileSettings,
  parseProfileState,
  resolveThemedValues,
} from '@/lib/theme-stack';
import { resolveToastPosition } from '@/lib/toast/resolve-toast-position';
import { resolveTransientMotion } from '@/lib/transient-motion';
import { resolveUiScale } from '@/lib/ui-scale/resolve-ui-scale';
import { formatWindowTitle } from '@/lib/workbench-options/format-window-title';
import { resolvePanelAlignment } from '@/lib/workbench-options/resolve-panel-alignment';
import { resolveEditorShowTabs } from '@/lib/workbench-options/resolve-editor-show-tabs';
import {
  hotExitPromptsOnLeave,
  preferredThemeMode,
  resolvePanelAlignment as resolveCanonicalPanelAlignment,
  resolveEditorActionsLocation,
  resolveHotExit,
  resolvePreferredThemeName,
  resolveTerminalTabsEnabled,
} from '@/lib/workbench-options/resolve-settings-batch3';
import {
  resolveExtensionsAutoUpdate,
  resolveIgnoreRecommendations,
  resolveTelemetryLevel,
  resolveUpdateChannel,
  resolveWalkthroughsOpenOnInstall,
} from '@/lib/workbench-options/resolve-settings-batch4';
import { resolveShowTabs } from '@/lib/workbench-options/resolve-show-tabs';
import { resolveTerminalTabsEnabled } from '@/lib/workbench-options/resolve-settings-batch3';
import { resolveWorkbenchOptions } from '@/lib/workbench-options/resolve-workbench-options';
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
 * (docs/plans/settings-per-profile.md).
 */

export type SettingFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'slider'
  | 'color'
  | 'date'
  | 'password';

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingField {
  key: string;
  label: string;
  description?: string | undefined;
  type: SettingFieldType;
  default: unknown;
  options?: SettingOption[] | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  /** Display/input unit for numeric fields (px, ms, %, …); UX phase 32. */
  unit?: string;
  placeholder?: string;
  required?: boolean;
  danger?: SettingDanger | undefined;
}

export interface SettingSection {
  id: string;
  title: string;
  description?: string | undefined;
  fields: SettingField[];
}

export type SettingsValues = Record<string, unknown>;

/**
 * Tab SHAPE only (appearance.tabStyle); CSS in index.css [data-tab-style].
 * The old 'bottom-line'/'top-line' values conflated shape with the active
 * indication — they now parse as shape 'flat' + the matching
 * highlightStyle (see mergeWithDefaults migration).
 */
export type TabStyle = 'molded' | 'filled' | 'pill' | 'flat';

/**
 * Active/selected indication everywhere (appearance.highlightStyle); CSS
 * in index.css [data-highlight-style]. Default 'fill': a tinted fill in
 * the highlight colour, matching the filled look of the default pill
 * tabs without the old hard side bar on sidebar items.
 */
export type HighlightStyle =
  'fill' | 'bottom-line' | 'top-line' | 'side-line' | 'border' | 'dot' | 'glow';

const TAB_STYLES: readonly TabStyle[] = ['molded', 'filled', 'pill', 'flat'];
const HIGHLIGHT_STYLES: readonly HighlightStyle[] = [
  'fill',
  'bottom-line',
  'top-line',
  'side-line',
  'border',
  'dot',
  'glow',
];
/** Legacy tabStyle values that were really highlight styles. */
const LEGACY_TAB_HIGHLIGHT: Record<string, HighlightStyle> = {
  'bottom-line': 'bottom-line',
  'top-line': 'top-line',
};

export function defaultValues(): SettingsValues {
  return { ...SETTING_DEFAULTS };
}

/** Keep only known keys, filling missing ones from schema defaults. */
export function mergeWithDefaults(rawValues: SettingsValues | null | undefined): SettingsValues {
  const values = rawValues ? migrateSettingKeys(rawValues) : rawValues;
  const merged = defaultValues();
  if (values) {
    for (const key of Object.keys(SETTING_DEFAULTS)) {
      if (key in values) merged[key] = values[key];
    }
    // Non-schema extras that ride along in the same record (account-synced):
    // pinned panels + keybinding overrides.
    if (Array.isArray(values['general.pinnedPanels'])) {
      // Document + Code merge: legacy 'editor' pin becomes 'document'.
      merged['general.pinnedPanels'] = migratePinnedPanels(values['general.pinnedPanels']);
    }
    merged['general.pinnedPanelsDocumentMigrated'] = true;
    if (values['keybindings.overrides'] && typeof values['keybindings.overrides'] === 'object') {
      merged['keybindings.overrides'] = values['keybindings.overrides'];
    }
    if (
      values['keybindings.whenClauses'] &&
      typeof values['keybindings.whenClauses'] === 'object'
    ) {
      merged['keybindings.whenClauses'] = values['keybindings.whenClauses'];
    }
    if (values['appearance.themeVars'] && typeof values['appearance.themeVars'] === 'object') {
      merged['appearance.themeVars'] = values['appearance.themeVars'];
    }
    // Theme stack/profile state + icon mappings ride along (see theme-stack.ts).
    for (const extra of [
      'appearance.profileState',
      'appearance.panelIconMappings',
      'appearance.fileIconMappings',
      'appearance.customIcons',
      'general.contextMenu',
      // Status-bar item visibility toggles + per-file language modes
      // (VS Code slice 6 pickers; written by the status bar itself).
      'general.hiddenStatusItems',
      'editor.languageOverrides',
    ]) {
      if (extra in values) merged[extra] = values[extra];
    }
    // Shell layout config (null = not edited yet, seed from locations).
    if ('general.shellLayout' in values) {
      merged['general.shellLayout'] = values['general.shellLayout'];
    }
    // Tab style + highlight style ride along even before/without a
    // settings.yaml field, so a stored value is never dropped by the
    // schema merge. Migration: legacy tabStyle 'bottom-line'/'top-line'
    // (shape + active line in one value) becomes shape 'flat' — the flat
    // full-height geometry those styles always had — plus the matching
    // highlightStyle, unless a valid highlightStyle is already stored
    // (that explicit choice wins; the shape still migrates to 'flat').
    // The migrated record is what gets persisted on the next save, so
    // storage self-heals; old values keep parsing here indefinitely.
    const rawTabStyle = values['appearance.tabStyle'];
    const rawHighlightStyle = values['appearance.highlightStyle'];
    const legacyHighlight =
      typeof rawTabStyle === 'string' ? LEGACY_TAB_HIGHLIGHT[rawTabStyle] : undefined;
    if (legacyHighlight) {
      merged['appearance.tabStyle'] = 'flat';
    } else if (typeof rawTabStyle === 'string') {
      merged['appearance.tabStyle'] = rawTabStyle;
    }
    if (HIGHLIGHT_STYLES.includes(rawHighlightStyle as HighlightStyle)) {
      merged['appearance.highlightStyle'] = rawHighlightStyle;
    } else if (legacyHighlight) {
      merged['appearance.highlightStyle'] = legacyHighlight;
    }
    // An invalid stored highlightStyle falls back to the schema default
    // ('fill') instead of propagating into the form/validation.
  }
  // Settings are per profile: a legacy global record seeds the active
  // profile's snapshot from its current values (docs/plans/
  // settings-per-profile.md). Every load path passes through here.
  return migrateLegacyProfileSettings(merged);
}

// --- localStorage persistence ------------------------------------------------

const LOCAL_KEY = 'dockflow-settings';

export interface StoredSettings {
  values: SettingsValues;
  updatedAt: string | null;
}

/**
 * The local mirror belongs to one account
 * (`dockflow-settings:<userId|anonymous>`, docs/plans/async-ownership.md):
 * switching account swaps to that account's copy, so one account's
 * settings never render for — or sync into — the next. The legacy
 * unkeyed copy migrates once: the first signed-in account claims it.
 */
export function loadLocalSettings(userId: string | null = currentAccountId()): StoredSettings {
  try {
    const key = accountMirrorKey(LOCAL_KEY, userId);
    let raw = localStorage.getItem(key);
    if (!raw && userId) {
      const legacy = localStorage.getItem(LOCAL_KEY);
      if (legacy) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(LOCAL_KEY);
        raw = legacy;
      }
    }
    if (!raw && !userId) raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return { values: defaultValues(), updatedAt: null };
    const parsed = JSON.parse(raw) as Partial<StoredSettings>;
    return {
      values: mergeWithDefaults(parsed.values),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { values: defaultValues(), updatedAt: null };
  }
}

export function saveLocalSettings(
  values: SettingsValues,
  updatedAt: string,
  userId: string | null = currentAccountId(),
): void {
  try {
    localStorage.setItem(
      accountMirrorKey(LOCAL_KEY, userId),
      JSON.stringify({ values, updatedAt }),
    );
    // An account-owned write retires the legacy unkeyed copy so a later
    // account can never claim stale values.
    if (userId) localStorage.removeItem(LOCAL_KEY);
  } catch {
    // Storage full/blocked: server copy (when signed in) still persists.
  }
}

// --- reactive current values -------------------------------------------------
// Components read live settings via useSetting(); applySettings() is the
// single entry point that updates the snapshot, the DOM, and the app store.

let currentValues: SettingsValues = defaultValues();
let settingsAppliedOnce = false;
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

let hotExitGuardInstalled = false;
/** files.hotExit=off: prompt before leaving with dirty editors. */
function ensureHotExitGuard(): void {
  if (hotExitGuardInstalled || typeof window === 'undefined') return;
  hotExitGuardInstalled = true;
  window.addEventListener('beforeunload', (event) => {
    const dirty = Object.values(useAppStore.getState().dirtyFiles ?? {}).filter(Boolean).length;
    if (hotExitPromptsOnLeave(currentValues['files.hotExit'], dirty)) {
      event.preventDefault();
    }
  });
}

/** Apply every setting that has real app behaviour. */
export function applySettings(unmigratedValues: SettingsValues): void {
  const rawValues = migrateSettingKeys(unmigratedValues);
  // Theme stack resolution: defaults -> stack layers -> user overrides
  // (diff vs the stack base). Everything below reads the effective values.
  const profileState = parseProfileState(rawValues['appearance.profileState']);
  // Lazy built-in profile layers: stored live values carry the resolved
  // look until they arrive, then re-resolve against the real documents.
  void ensureStackProfiles(profileState).then((loaded) => {
    if (loaded) applySettings(rawValues);
  });
  const values = resolveThemedValues(rawValues, profileState);
  const merged = mergeWithDefaults(values);
  // A patch that doesn't mention the shell layout (e.g. Settings form state
  // captured before an edit) must not wipe a stored layout.
  if (!('general.shellLayout' in values) && 'general.shellLayout' in currentValues) {
    merged['general.shellLayout'] = currentValues['general.shellLayout'];
  }
  // Same for the sidebar section view: a patch that doesn't mention it
  // (e.g. Settings form state captured before a switch) must not reset
  // the lower sidebar section back to Files.
  if (!('general.sidebarSection' in values) && 'general.sidebarSection' in currentValues) {
    merged['general.sidebarSection'] = currentValues['general.sidebarSection'];
  }
  // Snapshot before overwriting: patches that omit density/tabStyle/accent
  // must keep the live choice, not fall back to schema defaults.
  const previousValues = currentValues;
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
  const store = useAppStore.getState();

  const language = values['general.language'];
  if (typeof language === 'string' && language && i18n.language !== language) {
    void ensureLanguage(language);
  }

  // Theme: dark / light / system (resolved into the store + document class).
  const workbench = resolveWorkbenchOptions(merged);
  const theme = workbench.autoDetectColorScheme ? 'system' : values['appearance.theme'];
  const resolveTheme = (): 'dark' | 'light' => {
    if (theme === 'light') return 'light';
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
        if (
          currentValues['appearance.theme'] === 'system' ||
          currentValues['window.autoDetectColorScheme'] === true
        ) {
          const next = resolveTheme();
          useAppStore.getState().setResolvedTheme(next);
          document.documentElement.classList.toggle('dark', next === 'dark');
          document.documentElement.classList.toggle('light', next === 'light');
          applyThemeOverrides(
            parseThemeOverrides(currentValues['appearance.themeVars']),
            next,
            validAccent(currentValues),
          );
          emitSettings();
        }
      });
    }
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
    const attr = `density${surface[0].toUpperCase()}${surface.slice(1)}`;
    document.documentElement.dataset[attr] = resolveSurfaceDensity(raw);
  }
  // Per-region density (§B): same shape, scoped in CSS to each shell
  // region's container so e.g. a compact sidebar can sit beside a
  // comfortable main area. Region blocks sit after the surface blocks,
  // so an explicit region wins inside its region only.
  for (const region of DENSITY_REGIONS) {
    const key = regionDensityKey(region);
    const raw = key in values ? values[key] : previousValues[key];
    const attr = `densityRegion${region[0].toUpperCase()}${region.slice(1)}`;
    document.documentElement.dataset[attr] = resolveRegionDensity(raw);
  }
  const touchRaw =
    'appearance.touchMode' in values
      ? values['appearance.touchMode']
      : previousValues['appearance.touchMode'];
  document.documentElement.dataset.touchMode = touchRaw === true ? 'on' : 'off';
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
  // Legacy workbench.editorShowTabs is migrated into the canonical key
  // in merged values; canonical workbench.editor.showTabs wins when present.
  if ('workbench.editor.showTabs' in values) {
    document.documentElement.dataset.showTabs = resolveShowTabs(
      merged['workbench.editor.showTabs'],
    );
  }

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
  document.documentElement.dataset.windowControls =
    values['appearance.windowControls'] === 'macos' ||
    values['appearance.windowControls'] === 'windows' ||
    values['appearance.windowControls'] === 'custom'
      ? (values['appearance.windowControls'] as string)
      : 'none';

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
  // workbench.panelAlignment: secondary panel horizontal extent
  // (index.css insets the tagged panel edge group at bottom/top).
  document.documentElement.dataset.panelAlignment = resolvePanelAlignment(
    'workbench.panelAlignment' in values
      ? values['workbench.panelAlignment']
      : previousValues['workbench.panelAlignment'],
  );
  // Canonical VS Code keys (settings batches 3/4): same datasets, the
  // dotted canonical spelling wins when a profile/settings file uses it.
  if ('workbench.panel.alignment' in values) {
    document.documentElement.dataset.panelAlignment = resolveCanonicalPanelAlignment(
      merged['workbench.panel.alignment'],
    );
  }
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
  // Omnibar/command-palette backdrop (default: none = blur disabled).
  const backdropStyle = values['general.omnibarBackdropStyle'];
  const backdropBlur =
    typeof values['general.omnibarBackdropBlur'] === 'number'
      ? (values['general.omnibarBackdropBlur'] as number)
      : 12;
  const backdropColor =
    typeof values['general.omnibarBackdropColor'] === 'string' &&
    values['general.omnibarBackdropColor']
      ? (values['general.omnibarBackdropColor'] as string)
      : '#000000';
  const backdropOpacity =
    typeof values['general.omnibarBackdropOpacity'] === 'number'
      ? (values['general.omnibarBackdropOpacity'] as number)
      : 45;
  const rootStyle = document.documentElement.style;
  const tint = `color-mix(in oklch, ${backdropColor} ${backdropOpacity}%, transparent)`;
  if (backdropStyle === 'blur') {
    rootStyle.setProperty('--omnibar-backdrop', 'var(--overlay)');
    rootStyle.setProperty('--omnibar-backdrop-filter', `blur(${backdropBlur}px)`);
  } else if (backdropStyle === 'frosted') {
    rootStyle.setProperty('--omnibar-backdrop', tint);
    rootStyle.setProperty(
      '--omnibar-backdrop-filter',
      `blur(${Math.max(backdropBlur, 16)}px) saturate(160%) brightness(1.05)`,
    );
  } else if (backdropStyle === 'color') {
    rootStyle.setProperty('--omnibar-backdrop', tint);
    rootStyle.setProperty('--omnibar-backdrop-filter', 'none');
  } else {
    rootStyle.setProperty('--omnibar-backdrop', 'var(--overlay)');
    rootStyle.setProperty('--omnibar-backdrop-filter', 'none');
  }

  // Parametric theme overrides apply last (win over accent colour).
  const themeOverrides = parseThemeOverrides(values['appearance.themeVars']);
  applyThemeOverrides(themeOverrides, resolved, accent);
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
  // terminal.integrated.tabs.enabled: hide the Terminal tab in tab
  // strips (index.css [data-terminal-tabs="off"]).
  document.documentElement.dataset.terminalTabs = resolveTerminalTabsEnabled(
    merged['terminal.integrated.tabs.enabled'],
  )
    ? 'on'
    : 'off';
  // Location settings keep applying after the shell layout is
  // customised: a changed location moves/removes its element in the
  // stored layout (which then persists on the next save via
  // currentValues). The first apply only records the loaded values,
  // so a stored layout is never rearranged on startup.
  if (settingsAppliedOnce) {
    const storedLayout = parseShellLayout(currentValues['general.shellLayout']);
    if (storedLayout) {
      let nextLayout = storedLayout;
      for (const [key, elementId] of [
        ['general.omnibarLocation', 'omnibar'],
        ['general.settingsButtonLocation', 'settings-button'],
        ['general.languageMenuLocation', 'language-menu'],
        ['general.secondaryPanelToggleLocation', 'secondary-panel-toggle'],
        ['general.secondarySidebarToggleLocation', 'secondary-sidebar-toggle'],
      ] as const) {
        if (key in values && values[key] !== previousValues[key]) {
          nextLayout = withShellElementLocation(
            nextLayout,
            elementId,
            shellRegionForLocation(values[key]),
          );
        }
      }
      if (nextLayout !== storedLayout) {
        currentValues['general.shellLayout'] = nextLayout;
        merged['general.shellLayout'] = nextLayout;
      }
    }
  }
  settingsAppliedOnce = true;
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
  const shellLayout = parseShellLayout(currentValues['general.shellLayout']);
  if (shellLayout) {
    applyShellLayout(shellLayout, true);
  } else {
    applyShellLayout(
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
      false,
    );
  }
  const overrides = values['keybindings.overrides'];
  // Absent = no overrides: clear, so removing the last override (or
  // switching to a profile/account without any) takes effect instead
  // of leaving the previous bindings live.
  setBindingOverrides(
    overrides && typeof overrides === 'object' ? (overrides as Record<string, string>) : {},
  );
  const whenClauses = values['keybindings.whenClauses'];
  setWhenClauseOverrides(
    whenClauses && typeof whenClauses === 'object' ? (whenClauses as Record<string, string>) : {},
  );
  emitSettings();
}

/**
 * Patch settings values (pinned panels, keybindings, …): persist locally,
 * apply live, and notify subscribers — the shell syncs to the account.
 */
export function updateSettingsValues(patch: SettingsValues): SettingsValues {
  const next = { ...currentValues, ...patch };
  saveLocalSettings(next, new Date().toISOString());
  applySettings(next);
  return next;
}

/** Whether destructive actions must ask first (general.confirmDestructive). */
export function confirmDestructiveEnabled(): boolean {
  return currentValues['general.confirmDestructive'] !== false;
}
  hotExitPromptsOnLeave,
  preferredThemeMode,
  resolveEditorActionsLocation,
  resolveHotExit,
  resolvePanelAlignment,
  resolvePreferredThemeName,
  resolveTerminalTabsEnabled,
} from '@/lib/workbench-options/resolve-settings-batch3';
  resolveExtensionsAutoUpdate,
  resolveIgnoreRecommendations,
  resolveTelemetryLevel,
  resolveUpdateChannel,
  resolveWalkthroughsOpenOnInstall,
} from '@/lib/workbench-options/resolve-settings-batch4';
import {
  resolveAutoForwardPorts,
  resolveDebugOpenDebug,
  resolveDebugToolBarLocation,
  resolveInlineChatEnabled,
  resolveOpenRepositoryInParentFolders,
  resolveSimpleDialogEnable,
  resolveWorkspaceTrustEnabled,
} from '@/lib/workbench-options/resolve-settings-batch5';
import { resolveShowTabs } from '@/lib/workbench-options/resolve-show-tabs';
 * Dynamic settings: the form schema lives in `settings.json` at the project
let hotExitGuardInstalled = false;
/** files.hotExit=off: prompt before leaving with dirty editors. */
function ensureHotExitGuard(): void {
  if (hotExitGuardInstalled || typeof window === 'undefined') return;
  hotExitGuardInstalled = true;
  window.addEventListener('beforeunload', (event) => {
    const dirty = Object.values(useAppStore.getState().dirtyFiles ?? {}).filter(Boolean).length;
    if (hotExitPromptsOnLeave(currentValues['files.hotExit'], dirty)) {
      event.preventDefault();
    // settings.json field, so a stored value is never dropped by the
  const systemMode = (): 'dark' | 'light' =>
    window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  const resolveTheme = (): 'dark' | 'light' => {
    if (theme === 'light') return 'light';
    if (theme !== 'system') return 'dark';
    const mode = systemMode();
    const preferred = resolvePreferredThemeName(
      merged[
        mode === 'dark' ? 'workbench.preferredDarkColorTheme' : 'workbench.preferredLightColorTheme'
      ],
      mode,
    document.documentElement.dataset.preferredColorTheme = preferred;
    return preferredThemeMode(preferred, mode);
    'workbench.editor.showTabs' in values
      ? merged['workbench.editor.showTabs']
      : previousValues['workbench.editor.showTabs'];
  document.documentElement.dataset.showTabs = resolveShowTabs(showTabsRaw);
    merged['workbench.panel.alignment'],
  document.documentElement.dataset.editorActionsLocation = resolveEditorActionsLocation(
    merged['workbench.editor.editorActionsLocation'],
  document.documentElement.dataset.terminalTabs = resolveTerminalTabsEnabled(
    merged['terminal.integrated.tabs.enabled'],
    ? 'on'
    : 'off';
  document.documentElement.dataset.hotExit = resolveHotExit(merged['files.hotExit']);
  ensureHotExitGuard();
  document.documentElement.dataset.walkthroughsOpenOnInstall = resolveWalkthroughsOpenOnInstall(
    merged['workbench.welcomePage.walkthroughs.openOnInstall'],
  document.documentElement.dataset.telemetryLevel = resolveTelemetryLevel(
    merged['telemetry.telemetryLevel'],
  document.documentElement.dataset.updateChannel = resolveUpdateChannel(merged['update.channel']);
  document.documentElement.dataset.extensionsAutoUpdate = resolveExtensionsAutoUpdate(
    merged['extensions.autoUpdate'],
  document.documentElement.dataset.openRepositoryInParentFolders =
    resolveOpenRepositoryInParentFolders(merged['git.openRepositoryInParentFolders']);
  document.documentElement.dataset.debugToolBarLocation = resolveDebugToolBarLocation(
    merged['debug.toolBarLocation'],
  );
  document.documentElement.dataset.debugOpenDebug = resolveDebugOpenDebug(
    merged['debug.openDebug'],
  document.documentElement.dataset.workspaceTrustEnabled = resolveWorkspaceTrustEnabled(
    merged['security.workspace.trust.enabled'],
  )
  document.documentElement.dataset.autoForwardPorts = resolveAutoForwardPorts(
    merged['remote.autoForwardPorts'],
  document.documentElement.dataset.inlineChatEnabled = resolveInlineChatEnabled(
    merged['inlineChat.enabled'],
  document.documentElement.dataset.simpleDialogEnable = resolveSimpleDialogEnable(
    merged['files.simpleDialog.enable'],
  document.documentElement.dataset.extensionsIgnoreRecommendations = resolveIgnoreRecommendations(
    merged['extensions.ignoreRecommendations'],
  // appearance.iconSize (px, 16 = stock) drives --icon-size so every
  // lucide/animated icon follows the setting (index.css icon rules);
  // a profile/theme --icon-size override still wins (applied last).
  // the iconSize-derived --icon-size above; restore it unless the theme
  // itself overrides --icon-size.
