import { describe, expect, test } from 'bun:test';
import {
  BUNDLED_THEME_PROFILES,
  bundledProfileSettings,
  bundledProfileThemeVars,
  hexLuminance,
  resolveBundledThemeSelection,
  selectBundledThemeProfile,
  validateBundledThemeProfiles,
} from '../../../packages/client/src/lib/vscode-bundled-theme-profiles';
import { VSCODE_BUNDLED_THEMES } from '../../../packages/client/src/lib/vscode-theme-catalogue';

describe('VS Code bundled theme profiles (§17)', () => {
  test('every bundled theme ships a selectable profile, catalogue order kept', () => {
    expect(BUNDLED_THEME_PROFILES.map((entry) => entry.vscodeId)).toEqual(
      VSCODE_BUNDLED_THEMES.map((entry) => entry.id),
    );
    expect(BUNDLED_THEME_PROFILES.map((entry) => entry.slug)).toEqual([
      'vscode-default-dark-modern',
      'vscode-default-dark',
      'vscode-default-light-modern',
      'vscode-default-light',
      'vscode-default-high-contrast',
      'vscode-default-high-contrast-light',
    ]);
    expect(validateBundledThemeProfiles(BUNDLED_THEME_PROFILES)).toEqual([]);
  });

  test('core colour sets are complete, mapped and mode-consistent', () => {
    for (const entry of BUNDLED_THEME_PROFILES) {
      const { vars, unmapped, invalid } = bundledProfileThemeVars(entry);
      expect(unmapped, entry.vscodeId).toEqual([]);
      expect(invalid, entry.vscodeId).toEqual([]);
      expect(Object.keys(vars).length, entry.vscodeId).toBeGreaterThanOrEqual(20);
      const luminance = hexLuminance(entry.colors['editor.background'] ?? '');
      expect(luminance, entry.vscodeId).not.toBeNull();
      expect((luminance ?? 1) < 0.5, entry.vscodeId).toBe(entry.mode === 'dark');
    }
    const darkModern = selectBundledThemeProfile('Default Dark Modern');
    expect(darkModern?.colors['editor.background']).toBe('#1f1f1f');
    expect(darkModern?.colors['activityBar.background']).toBe('#181818');
    const lightModern = selectBundledThemeProfile('Light Modern');
    expect(lightModern?.colors['editor.background']).toBe('#ffffff');
    expect(lightModern?.colors['sideBar.background']).toBe('#f8f8f8');
    for (const label of ['Dark High Contrast', 'Light High Contrast']) {
      expect(selectBundledThemeProfile(label)?.colors.contrastBorder).toBeDefined();
    }
  });

  test('selection settings match the imported-theme profile shape', () => {
    const dark = selectBundledThemeProfile('vscode-default-dark');
    expect(dark).not.toBeNull();
    if (!dark) return;
    const darkSettings = bundledProfileSettings(dark);
    expect(darkSettings['appearance.theme']).toBe('dark');
    expect(darkSettings['appearance.themeVars'].dark['--editor-background']).toBe('#1e1e1e');
    expect(darkSettings['appearance.themeVars'].light).toEqual({});

    const light = selectBundledThemeProfile('default light+');
    expect(light?.label).toBe('Light+');
    if (!light) return;
    const lightSettings = bundledProfileSettings(light);
    expect(lightSettings['appearance.theme']).toBe('light');
    expect(lightSettings['appearance.themeVars'].light['--statusbar-background']).toBe('#007acc');
    expect(lightSettings['appearance.themeVars'].dark).toEqual({});
  });

  test('selection resolution: explicit, OS-scheme preference, default, refusal', () => {
    expect(resolveBundledThemeSelection({}).profile?.label).toBe('Dark Modern');
    expect(resolveBundledThemeSelection({}).source).toBe('default');
    const explicit = resolveBundledThemeSelection({
      selected: 'Default Light+',
      osScheme: 'dark',
      preferredDark: 'Default Dark+',
    });
    expect(explicit.profile?.label).toBe('Light+');
    expect(explicit.source).toBe('selected');
    const preferred = resolveBundledThemeSelection({
      osScheme: 'light',
      preferredDark: 'Default Dark+',
      preferredLight: 'Default High Contrast Light',
    });
    expect(preferred.profile?.label).toBe('Light High Contrast');
    expect(preferred.source).toBe('preferred-light');
    const unknown = resolveBundledThemeSelection({ selected: 'Monokai' });
    expect(unknown.profile).toBeNull();
    expect(unknown.issue).toContain('Monokai');
    expect(selectBundledThemeProfile('')).toBeNull();
  });

  test('named issues: missing, unknown, unmapped, invalid, luminance', () => {
    const broken = BUNDLED_THEME_PROFILES.filter(
      (entry) => entry.vscodeId !== 'Default Light+',
    ).map((entry) =>
      entry.vscodeId === 'Default Dark Modern'
        ? {
            ...entry,
            colors: {
              ...entry.colors,
              'editor.background': '#ffffff',
              'madeUp.key': '#000000',
              'sideBar.background': 'url(evil)',
            },
          }
        : entry,
    );
    broken.push({
      vscodeId: 'Monokai',
      label: 'Monokai',
      type: 'dark',
      mode: 'dark',
      slug: 'vscode-default-dark-modern',
      colors: {},
    });
    const codes = validateBundledThemeProfiles(broken).map((issue) => issue.code);
    expect(codes).toContain('missing-bundled-theme');
    expect(codes).toContain('unknown-theme');
    expect(codes).toContain('duplicate-slug');
    expect(codes).toContain('unmapped-key');
    expect(codes).toContain('invalid-hex');
    expect(codes).toContain('editor-luminance-mismatch');
    const missingCore = validateBundledThemeProfiles(
      BUNDLED_THEME_PROFILES.map((entry) =>
        entry.vscodeId === 'Default Dark+'
          ? { ...entry, colors: { 'editor.background': '#1e1e1e' } }
          : entry,
      ),
    );
    expect(missingCore.map((issue) => issue.code)).toContain('missing-core-key');
  });

  test('hex luminance anchors', () => {
    expect(hexLuminance('#000000')).toBe(0);
    expect(hexLuminance('#ffffff')).toBeCloseTo(1);
    expect(hexLuminance('red')).toBeNull();
    expect(hexLuminance('#fff')).toBeNull();
  });
});
