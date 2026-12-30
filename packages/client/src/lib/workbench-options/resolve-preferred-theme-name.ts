import {
  DEFAULT_PREFERRED_DARK_THEME,
  DEFAULT_PREFERRED_LIGHT_THEME,
} from './resolve-settings-batch3';

export function resolvePreferredThemeName(value: unknown, mode: 'dark' | 'light'): string {
  const fallback = mode === 'dark' ? DEFAULT_PREFERRED_DARK_THEME : DEFAULT_PREFERRED_LIGHT_THEME;
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}
