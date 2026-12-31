import type { ImportedTheme } from '@/lib/theme-import/imported-theme';
import type { ProfileFolder } from './part-01';

/** Wrap a normalised foreign theme into a colour-only profile. */
export function importedThemeProfile(theme: ImportedTheme): ProfileFolder {
  const id =
    theme.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'imported-theme';
  return {
    manifest: { id, label: theme.name, description: theme.description, stack: ['color'] },
    layers: {
      color: {
        kind: 'color',
        label: `${theme.name} colour`,
        settings: {
          'appearance.theme': theme.light ? 'light' : 'dark',
          'appearance.themeVars': theme.light
            ? { dark: {}, light: theme.vars }
            : { dark: theme.vars, light: {} },
        },
      },
    },
  };
}
