import { describe, expect, test } from 'bun:test';
import { migrateThemeVars } from '../../../packages/client/src/lib/migrate-theme-vars';
import { parseThemeOverrides } from '../../../packages/client/src/lib/parse-theme-overrides';
import { THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { THEME_VAR_ALIASES } from '../../../packages/client/src/lib/theme-var-aliases';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';

describe('theme var aliases', () => {
  test('no alias present returns the input unchanged', () => {
    const vars = { '--background': '#000' };
    expect(migrateThemeVars(vars)).toBe(vars);
  });

  test('parseThemeOverrides keeps saved overrides per mode', () => {
    const parsed = parseThemeOverrides({
      dark: { '--background': '#333' },
      light: { '--foreground': '#111', junk: 3 },
    });
    expect(parsed.dark).toEqual({ '--background': '#333' });
    expect(parsed.light).toEqual({ '--foreground': '#111' });
  });

  test('aliases are not registered; their targets are', () => {
    const registered = new Set(THEME_VARIABLES.map((variable) => variable.name));
    for (const [alias, current] of Object.entries(THEME_VAR_ALIASES)) {
      expect(registered.has(alias)).toBe(false);
      expect(registered.has(current)).toBe(true);
    }
  });
});
