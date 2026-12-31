import type { SettingDanger } from '@/lib/dangerous-setting/setting-danger';

export type SettingFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'slider'
  | 'color'
  | 'font'
  | 'wallpaper'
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
  /** Per-feature feedback link (Labs flags, §22); rendered under the description. */
  feedbackUrl?: string | undefined;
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

export const TAB_STYLES: readonly TabStyle[] = ['molded', 'filled', 'pill', 'flat'];

export const HIGHLIGHT_STYLES: readonly HighlightStyle[] = [
  'fill',
  'bottom-line',
  'top-line',
  'side-line',
  'border',
  'dot',
  'glow',
];

/** Legacy tabStyle values that were really highlight styles. */
export const LEGACY_TAB_HIGHLIGHT: Record<string, HighlightStyle> = {
  'bottom-line': 'bottom-line',
  'top-line': 'top-line',
};

export const LOCAL_KEY = 'dockflow-settings';

export interface StoredSettings {
  values: SettingsValues;
  updatedAt: string | null;
}
