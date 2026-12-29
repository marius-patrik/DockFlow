import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../src/lib/parse-yaml';
import { profilePreviewSwatches } from '../../src/lib/profile-preview/profile-preview-swatches';

describe('profilePreviewSwatches (preview before apply)', () => {
  test('reads the colour layer mode vars in surface-to-status order', () => {
    const swatches = profilePreviewSwatches({
      'appearance.theme': 'light',
      'appearance.themeVars': {
        dark: { '--background': '#000000' },
        light: { '--background': '#ffffff', '--primary': '#0055cc', '--warning': '#b58900' },
      },
    });
    expect(swatches[0]).toEqual({ label: 'Background', value: '#ffffff' });
    expect(swatches).toContainEqual({ label: 'Primary', value: '#0055cc' });
    expect(swatches).toContainEqual({ label: 'Warning', value: '#b58900' });
    // Unset vars preview as the registry defaults they will apply as.
    expect(swatches.length).toBe(7);
  });

  test('accent colour fills Primary; junk values fall back, missing layer previews empty', () => {
    expect(
      profilePreviewSwatches({
        'appearance.theme': 'dark',
        'appearance.accentColor': '#0078d4',
        'appearance.themeVars': { dark: { '--background': 'red; } body { display:none' } },
      }),
    ).toContainEqual({ label: 'Primary', value: '#0078d4' });
    expect(profilePreviewSwatches(undefined)).toEqual([]);
    // An empty colour layer applies as the defaults, and previews so.
    expect(profilePreviewSwatches({}).length).toBe(7);
  });

  test('every built-in profile colour layer previews swatches', () => {
    const packs = ['chatgpt', 'claude', 'dockflow', 'macos', 'vscode', 'windows', 'windows-xp', 'zed'];
    for (const pack of packs) {
      const file = path.join(
        import.meta.dir,
        '..',
        '..',
        '.data',
        'resourcepacks',
        pack,
        'profiles',
        'color.yaml',
      );
      const doc = parseYaml<{ settings?: Record<string, unknown> }>(readFileSync(file, 'utf8'));
      const swatches = profilePreviewSwatches(doc?.settings);
      expect(swatches.length).toBeGreaterThanOrEqual(4);
      expect(swatches.some((swatch) => swatch.label === 'Background')).toBe(true);
    }
  });
});
