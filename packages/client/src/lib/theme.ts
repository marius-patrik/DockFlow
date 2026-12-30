export type ThemeVarType = 'color' | 'length' | 'number' | 'font' | 'shadow' | 'text';

export interface ThemeVariable {
  /** CSS custom property name, e.g. --background */
  name: string;
  label: string;
  group: string;
  type: ThemeVarType;
  dark: string;
  light: string;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  unit?: string;
}

export interface ThemeOverrides {
  preset?: string | undefined;
  dark: Record<string, string>;
  light: Record<string, string>;
}

export const EMPTY_THEME_OVERRIDES: ThemeOverrides = { dark: {}, light: {} };
