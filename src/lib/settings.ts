import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import i18n from '@/i18n';
import { setBindingOverrides } from '@/lib/keybindings';
import { defaultShellLayout, parseShellLayout } from '@/lib/shell-layout';
import { applyThemeOverrides, parseThemeOverrides } from '@/lib/theme';
import { type OmnibarLocation, type TabDisplay, useAppStore } from '@/store/app-store';
import schemaJson from '../../settings.json';

/**
 * Dynamic settings: the form schema lives in `settings.json` at the project
 * root and is rendered by the Settings panel. Values are a flat key/value
 * record persisted in localStorage AND per-account in Postgres
 * (`user_settings` table via the `settings` tRPC router).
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
  description?: string;
  type: SettingFieldType;
  default: unknown;
  options?: SettingOption[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  required?: boolean;
}

export interface SettingSection {
  id: string;
  title: string;
  description?: string;
  fields: SettingField[];
}

export type SettingsValues = Record<string, unknown>;

export const SETTINGS_SCHEMA: { sections: SettingSection[] } = schemaJson as {
  sections: SettingSection[];
};

export const ALL_FIELDS: SettingField[] = SETTINGS_SCHEMA.sections.flatMap(
  (section) => section.fields,
);

export function defaultValues(): SettingsValues {
  return Object.fromEntries(ALL_FIELDS.map((field) => [field.key, field.default]));
}

/** Keep only known keys, filling missing ones from schema defaults. */
export function mergeWithDefaults(values: SettingsValues | null | undefined): SettingsValues {
  const merged = defaultValues();
  if (values) {
    for (const field of ALL_FIELDS) {
      if (field.key in values) merged[field.key] = values[field.key];
    }
    // Non-schema extras that ride along in the same record (account-synced):
    // pinned panels + keybinding overrides.
    if (Array.isArray(values['general.pinnedPanels'])) {
      merged['general.pinnedPanels'] = values['general.pinnedPanels'];
    }
    if (values['keybindings.overrides'] && typeof values['keybindings.overrides'] === 'object') {
      merged['keybindings.overrides'] = values['keybindings.overrides'];
    }
    if (values['appearance.themeVars'] && typeof values['appearance.themeVars'] === 'object') {
      merged['appearance.themeVars'] = values['appearance.themeVars'];
    }
    // Shell layout config (null = not edited yet, seed from locations).
    if ('general.shellLayout' in values) {
      merged['general.shellLayout'] = values['general.shellLayout'];
    }
    // Tab style rides along even before/without a settings.json field, so a
    // stored value is never dropped by the schema merge.
    if (typeof values['appearance.tabStyle'] === 'string') {
      merged['appearance.tabStyle'] = values['appearance.tabStyle'];
    }
  }
  return merged;
}

function fieldSchema(field: SettingField): z.ZodType {
  switch (field.type) {
    case 'boolean':
      return z.boolean();
    case 'number':
    case 'slider': {
      let schema = z.number();
      if (field.min !== undefined) schema = schema.min(field.min);
      if (field.max !== undefined) schema = schema.max(field.max);
      return schema;
    }
    case 'select': {
      const values = (field.options ?? []).map((option) => option.value);
      return values.length > 0 ? z.enum(values as [string, ...string[]]) : z.string();
    }
    case 'multiselect':
      return z.array(z.string());
    case 'color':
      return z
        .string()
        .regex(
          /^(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|oklch\([^)]+\)|transparent)$/,
          'Use a hex, rgba() or oklch() colour',
        );
    case 'date':
      return field.required
        ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')
        : z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')]);
    default: {
      let schema = z.string();
      if (field.required) schema = schema.min(1, 'Required');
      return schema;
    }
  }
}

/** Zod schema for the whole values record, built from settings.json. */
export function buildSettingsSchema(): z.ZodType<SettingsValues> {
  return z.object(
    Object.fromEntries(ALL_FIELDS.map((field) => [field.key, fieldSchema(field)])),
  ) as z.ZodType<SettingsValues>;
}

/** Returns {fieldKey: message} for invalid values, empty when valid. */
export function validateSettings(values: SettingsValues): Record<string, string> {
  const result = buildSettingsSchema().safeParse(values);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '');
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

// --- localStorage persistence ------------------------------------------------

const LOCAL_KEY = 'dockflow-settings';

export interface StoredSettings {
  values: SettingsValues;
  updatedAt: string | null;
}

export function loadLocalSettings(): StoredSettings {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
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

export function saveLocalSettings(values: SettingsValues, updatedAt: string): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ values, updatedAt }));
  } catch {
    // Storage full/blocked: server copy (when signed in) still persists.
  }
}

// --- reactive current values -------------------------------------------------
// Components read live settings via useSetting(); applySettings() is the
// single entry point that updates the snapshot, the DOM, and the app store.

let currentValues: SettingsValues = defaultValues();
const settingsListeners = new Set<() => void>();
let settingsVersion = 0;

function emitSettings() {
  settingsVersion += 1;
  for (const listener of settingsListeners) listener();
}

export function getSettingsValues(): SettingsValues {
  return currentValues;
}

export function subscribeSettings(listener: () => void): () => void {
  settingsListeners.add(listener);
  return () => settingsListeners.delete(listener);
}

/** Live value of one setting; re-renders when settings are applied. */
export function useSetting<T = unknown>(key: string): T {
  useSyncExternalStore(
    subscribeSettings,
    () => settingsVersion,
    () => settingsVersion,
  );
  return currentValues[key] as T;
}

let systemThemeQuery: MediaQueryList | null = null;

/** UI density (appearance.density); CSS lives in index.css [data-density]. */
export type Density = 'compact' | 'comfortable' | 'spacious';
/** Dockview tab look (appearance.tabStyle); CSS in index.css [data-tab-style]. */
export type TabStyle = 'molded' | 'filled' | 'pill' | 'bottom-line' | 'top-line';

const TAB_STYLES: readonly TabStyle[] = ['molded', 'filled', 'pill', 'bottom-line', 'top-line'];

/** Sanitised accent colour, or null when unset/invalid (theme defaults). */
function validAccent(values: SettingsValues): string | null {
  const accent = values['appearance.accentColor'];
  return typeof accent === 'string' && accent && accent.length <= 64 && !/[;{}<>]/.test(accent)
    ? accent
    : null;
}

/** Apply every setting that has real app behaviour. */
export function applySettings(values: SettingsValues): void {
  const merged = mergeWithDefaults(values);
  // A patch that doesn't mention the shell layout (e.g. Settings form state
  // captured before an edit) must not wipe a stored layout.
  if (!('general.shellLayout' in values) && 'general.shellLayout' in currentValues) {
    merged['general.shellLayout'] = currentValues['general.shellLayout'];
  }
  // Snapshot before overwriting: patches that omit density/tabStyle/accent
  // must keep the live choice, not fall back to schema defaults.
  const previousValues = currentValues;
  currentValues = merged;
  const store = useAppStore.getState();

  const language = values['general.language'];
  if (typeof language === 'string' && language && i18n.language !== language) {
    void i18n.changeLanguage(language);
  }

  // Theme: dark / light / system (resolved into the store + document class).
  const theme = values['appearance.theme'];
  const resolveTheme = (): 'dark' | 'light' =>
    theme === 'light'
      ? 'light'
      : theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark'
        : 'dark';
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
    'appearance.accentColor' in values ? validAccent(values) : validAccent(previousValues);
  document.documentElement.dataset.accent = accent ? 'on' : 'off';

  const floatingCorners = values['appearance.floatingCorners'];
  document.documentElement.dataset.floatingCorners =
    floatingCorners === 'straight' ? 'straight' : 'rounded';

  // Density + tab style are pure CSS (index.css) keyed off these dataset
  // attributes, so changing them live-applies with no re-render. Unknown /
  // missing values fall back to the defaults (comfortable / pill); a patch
  // that doesn't mention them keeps the current choice. 'default' is an
  // accepted density alias for 'comfortable'.
  const densityRaw =
    'appearance.density' in values
      ? values['appearance.density']
      : previousValues['appearance.density'];
  const density: Density =
    densityRaw === 'compact' || densityRaw === 'spacious' ? densityRaw : 'comfortable';
  document.documentElement.dataset.density = density;

  const tabStyleRaw =
    'appearance.tabStyle' in values
      ? values['appearance.tabStyle']
      : previousValues['appearance.tabStyle'];
  const tabStyle: TabStyle = TAB_STYLES.includes(tabStyleRaw as TabStyle)
    ? (tabStyleRaw as TabStyle)
    : 'pill';
  document.documentElement.dataset.tabStyle = tabStyle;

  const fontSize = values['appearance.fontSize'];
  if (typeof fontSize === 'number') {
    document.documentElement.style.fontSize = `${fontSize}px`;
  }

  const omnibar = values['general.omnibarLocation'];
  if (
    omnibar === 'header' ||
    omnibar === 'statusbar' ||
    omnibar === 'sidebar' ||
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
    store.setPinnedPanels(pinned as string[]);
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
  applyThemeOverrides(parseThemeOverrides(values['appearance.themeVars']), resolved, accent);
  // Shell layout: stored config wins; otherwise seed from location settings.
  const shellLayout = parseShellLayout(currentValues['general.shellLayout']);
  if (shellLayout) {
    store.setShellLayout(shellLayout, true);
  } else {
    store.setShellLayout(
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
      }),
      false,
    );
  }
  const overrides = values['keybindings.overrides'];
  if (overrides && typeof overrides === 'object') {
    setBindingOverrides(overrides as Record<string, string>);
  }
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
