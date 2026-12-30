import type { ThemeOverrides, ThemeVariable } from './theme';

/** Effective value of a variable for a mode (override or registry default). */
export function themeValue(
  variable: ThemeVariable,
  mode: 'dark' | 'light',
  overrides: ThemeOverrides,
): string {
  return overrides[mode][variable.name] ?? variable[mode];
}
