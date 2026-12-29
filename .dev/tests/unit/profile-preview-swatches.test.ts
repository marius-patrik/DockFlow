import { describe, expect, test } from 'bun:test';
import { profilePreviewSwatches } from '../../../packages/client/src/lib/profile-preview/profile-preview-swatches';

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

  test('defaults profile (empty themeVars, grey accent) previews the default look', () => {
    const swatches = profilePreviewSwatches({
      'appearance.theme': 'dark',
      'appearance.accentColor': '#a3a3a3',
      'appearance.themeVars': { dark: {}, light: {} },
    });
    expect(swatches.length).toBe(7);
    expect(swatches[0]?.label).toBe('Background');
    expect(swatches).toContainEqual({ label: 'Primary', value: '#a3a3a3' });
  });
});
