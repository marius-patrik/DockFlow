import { describe, expect, test } from 'bun:test';
import { migrateThemeVars } from '../../src/lib/migrate-theme-vars';
import { parseThemeOverrides } from '../../src/lib/theme';
import { THEME_VARIABLES } from '../../src/lib/theme-registry';
import { THEME_VAR_ALIASES } from '../../src/lib/theme-var-aliases';

describe('theme var aliases', () => {
  test('alias fills the current name and is dropped', () => {
    expect(migrateThemeVars({ '--window-control-size': '14px' })).toEqual({
      '--window-control-disc-size': '14px',
    });
  });

  test('explicit current value wins over the alias', () => {
    expect(
      migrateThemeVars({
        '--window-control-size': '14px',
        '--window-control-disc-size': '16px',
      }),
    ).toEqual({ '--window-control-disc-size': '16px' });
  });

  test('var() references to aliases are rewritten', () => {
    expect(
      migrateThemeVars({
        '--window-control-glyph-size': 'calc(var(--window-control-size) * 0.65)',
        '--custom': 'var(--window-control-foreground, red)',
      }),
    ).toEqual({
      '--window-control-glyph-size': 'calc(var(--window-control-disc-size) * 0.65)',
      '--custom': 'var(--window-control-glyph-foreground, red)',
    });
  });

  test('no alias present returns the input unchanged', () => {
    const vars = { '--background': '#000' };
    expect(migrateThemeVars(vars)).toBe(vars);
  });

  test('parseThemeOverrides migrates saved overrides per mode', () => {
    const parsed = parseThemeOverrides({
      dark: { '--window-control-hover-background': '#333' },
      light: { '--window-control-foreground': '#111', junk: 3 },
    });
    expect(parsed.dark).toEqual({ '--window-control-button-hover-background': '#333' });
    expect(parsed.light).toEqual({ '--window-control-glyph-foreground': '#111' });
  });

  test('aliases are not registered; their targets are', () => {
    const registered = new Set(THEME_VARIABLES.map((variable) => variable.name));
    for (const [alias, current] of Object.entries(THEME_VAR_ALIASES)) {
      expect(registered.has(alias)).toBe(false);
      expect(registered.has(current)).toBe(true);
    }
  });
});
