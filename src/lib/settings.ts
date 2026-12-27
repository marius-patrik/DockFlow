import { z } from 'zod';
import i18n from '@/i18n';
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
      return z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a #rrggbb colour');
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

/** Apply settings that have real app behaviour (language, accent, density). */
export function applySettings(values: SettingsValues): void {
  const language = values['general.language'];
  if (typeof language === 'string' && language && i18n.language !== language) {
    void i18n.changeLanguage(language);
  }
  const accent = values['appearance.accentColor'];
  if (typeof accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(accent)) {
    document.documentElement.style.setProperty('--dockflow-accent', accent);
  }
  const density = values['appearance.density'];
  if (typeof density === 'string') {
    document.documentElement.dataset.density = density;
  }
  const omnibar = values['general.omnibarLocation'];
  if (
    omnibar === 'header' ||
    omnibar === 'statusbar' ||
    omnibar === 'sidebar' ||
    omnibar === 'hidden' ||
    omnibar === 'floating'
  ) {
    useAppStore.getState().setOmnibarLocation(omnibar as OmnibarLocation);
  }
  const tabDisplay = values['appearance.tabDisplay'];
  if (tabDisplay === 'icon' || tabDisplay === 'icon-text' || tabDisplay === 'text') {
    useAppStore.getState().setTabDisplay(tabDisplay as TabDisplay);
  }
}
