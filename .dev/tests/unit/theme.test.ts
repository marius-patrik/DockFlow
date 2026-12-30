import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { accentDerivedVars } from '../../../packages/client/src/lib/accent-derived-vars';
import { parseThemeOverrides } from '../../../packages/client/src/lib/parse-theme-overrides';
import { EMPTY_THEME_OVERRIDES, type ThemeVariable } from '../../../packages/client/src/lib/theme';
import { THEME_GROUPS, THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { themeValue } from '../../../packages/client/src/lib/theme-value';

describe('theme apply/parse logic', () => {
  test('parseThemeOverrides keeps only --vars with string values', () => {
    expect(
      parseThemeOverrides({
        preset: 'zed',
        dark: { '--background': '#000', plain: 'x', '--num': 3 },
        light: 'junk',
      }),
    ).toEqual({ preset: 'zed', dark: { '--background': '#000' }, light: {} });
    expect(parseThemeOverrides(null)).toEqual({ dark: {}, light: {} });
    expect(parseThemeOverrides('junk')).toEqual({ dark: {}, light: {} });
  });

  test('themeValue prefers the mode override over the registry default', () => {
    const variable: ThemeVariable = {
      name: '--background',
      label: 'Background',
      group: 'Core',
      type: 'color',
      dark: '#111',
      light: '#eee',
    };
    expect(themeValue(variable, 'dark', EMPTY_THEME_OVERRIDES)).toBe('#111');
    expect(themeValue(variable, 'dark', { dark: { '--background': '#222' }, light: {} })).toBe(
      '#222',
    );
  });

  test('accentDerivedVars drives primary/ring from the accent', () => {
    const vars = accentDerivedVars('#3366ff', 'dark');
    expect(vars['--primary']).toBe('#3366ff');
    // Ring keeps the accent hue, lightness clamped visible on dark.
    expect(vars['--ring']).toBe('oklch(from #3366ff clamp(0.62, l, 0.88) min(c, 0.18) h)');
    expect(accentDerivedVars('#3366ff', 'light')['--ring']).toBe(
      'oklch(from #3366ff clamp(0.32, l, 0.52) min(c, 0.18) h)',
    );
    expect(vars['--dockflow-accent']).toBe('#3366ff');
  });

  test('registry is the single catalogue source', () => {
    // Exact ID set: registry names are exactly the variables the generated
    // theme CSS defines, each resolving to a group and dark/light values.
    const themeCss = readFileSync(
      new URL('../../../packages/client/src/theme-defaults.generated.css', import.meta.url),
      'utf8',
    );
    const cssVariableNames = [...new Set(themeCss.match(/--[a-z0-9-]+(?=\s*:)/g) ?? [])].sort();
    expect(THEME_VARIABLES.map((variable) => variable.name).sort()).toEqual(cssVariableNames);
    expect(THEME_VARIABLES.every((variable) => THEME_GROUPS.includes(variable.group))).toBe(true);
    expect(THEME_VARIABLES.every((variable) => variable.dark && variable.light)).toBe(true);
    expect(THEME_GROUPS).toContain('Core');
    const names = THEME_VARIABLES.map((variable) => variable.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
