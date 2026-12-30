import { describe, expect, test } from 'bun:test';
import {
  auditThemeColors,
  CORE_THEME_COLOR_KEYS,
  themePickerGroups,
  VSCODE_BUNDLED_THEMES,
  type VscodeThemeEntry,
  validateThemeCatalogue,
} from '../../../packages/client/src/lib/vscode-theme-catalogue';

describe('VS Code theme catalogue (PLAN 82)', () => {
  test('bundled catalogue is the six VS Code themes, Dark Modern default', () => {
    expect(VSCODE_BUNDLED_THEMES.map((theme) => theme.label)).toEqual([
      'Dark Modern',
      'Dark+',
      'Light Modern',
      'Light+',
      'Dark High Contrast',
      'Light High Contrast',
    ]);
    expect(VSCODE_BUNDLED_THEMES.filter((theme) => theme.isDefault).map((t) => t.id)).toEqual([
      'Default Dark Modern',
    ]);
    expect(validateThemeCatalogue(VSCODE_BUNDLED_THEMES)).toEqual([]);
  });

  test('named issues: missing bundled, duplicates, default rules', () => {
    const broken: VscodeThemeEntry[] = VSCODE_BUNDLED_THEMES.filter(
      (theme) => theme.id !== 'Default Light+',
    ).map((theme) => ({ ...theme, isDefault: theme.type === 'light' }));
    broken.push({ ...VSCODE_BUNDLED_THEMES[0] } as (typeof VSCODE_BUNDLED_THEMES)[number]);
    const codes = validateThemeCatalogue(broken).map((issue) => issue.code);
    expect(codes).toContain('missing-bundled-theme');
    expect(codes).toContain('duplicate-id');
    expect(codes).toContain('duplicate-label');
    expect(codes).toContain('multiple-defaults');
    expect(
      validateThemeCatalogue(VSCODE_BUNDLED_THEMES.map((t) => ({ ...t, isDefault: false }))).map(
        (issue) => issue.code,
      ),
    ).toEqual(['no-default']);
    expect(
      validateThemeCatalogue(
        VSCODE_BUNDLED_THEMES.map((t) => ({ ...t, isDefault: t.id === 'Default Light Modern' })),
      ).map((issue) => issue.code),
    ).toEqual(['default-not-dark']);
  });

  test('picker groups preserve bundled order per type', () => {
    const groups = themePickerGroups(VSCODE_BUNDLED_THEMES);
    expect(groups.dark.map((theme) => theme.label)).toEqual(['Dark Modern', 'Dark+']);
    expect(groups.light.map((theme) => theme.label)).toEqual(['Light Modern', 'Light+']);
    expect(groups['hc-dark'].map((theme) => theme.label)).toEqual(['Dark High Contrast']);
    expect(groups['hc-light'].map((theme) => theme.label)).toEqual(['Light High Contrast']);
  });

  test('colour audit maps known keys, names unmapped, flags missing core', () => {
    const full = Object.fromEntries(CORE_THEME_COLOR_KEYS.map((key) => [key, '#000000']));
    const audit = auditThemeColors({ ...full, 'madeUp.key': '#ffffff' });
    expect(audit.missingCore).toEqual([]);
    expect(audit.unmapped).toEqual(['madeUp.key']);
    expect(audit.mapped).toEqual([...CORE_THEME_COLOR_KEYS].sort());
    expect(audit.coverage).toBeCloseTo(8 / 9);
    const sparse = auditThemeColors({ 'editor.background': '#ffffff' });
    expect(sparse.missingCore).toContain('editor.foreground');
    expect(sparse.coverage).toBe(1);
    expect(auditThemeColors({}).coverage).toBe(1);
  });
});
