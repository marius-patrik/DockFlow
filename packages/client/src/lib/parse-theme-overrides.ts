import { migrateThemeVars } from '@/lib/migrate-theme-vars';
import type { ThemeOverrides } from './theme';

export function parseThemeOverrides(raw: unknown): ThemeOverrides {
  if (!raw || typeof raw !== 'object') return { dark: {}, light: {} };
  const candidate = raw as Partial<ThemeOverrides>;
  const clean = (value: unknown): Record<string, string> => {
    if (!value || typeof value !== 'object') return {};
    return migrateThemeVars(
      Object.fromEntries(
        Object.entries(value as Record<string, unknown>).filter(
          ([key, entry]) => key.startsWith('--') && typeof entry === 'string',
        ),
      ) as Record<string, string>,
    );
  };
  return {
    preset: typeof candidate.preset === 'string' ? candidate.preset : undefined,
    dark: clean(candidate.dark),
    light: clean(candidate.light),
  };
}
