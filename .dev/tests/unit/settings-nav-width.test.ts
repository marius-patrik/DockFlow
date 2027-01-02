import { describe, expect, test } from 'bun:test';
import { SettingsNav } from '@dockflow/plugin-preferences/components/SettingsNav';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { THEME_VARIABLES as CLIENT_THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { migrateSettingKeys } from '../../../packages/lib/src/migrate-setting-keys';
import {
  resolveSettingsNavWidthRem,
  withSettingsNavWidthOverride,
} from '../../../packages/lib/src/settings-intent-group';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { renderThemeDefaultsCss } from '../../scripts/generate-theme-css';

/**
 * Settings nav column width (#1764): the column was a hardcoded
 * 176px, oversized for its longest labels and not adjustable. The
 * width is now the `--settings-nav-width` theme variable — registry
 * default 10rem, adjustable in the Theme editor and by profile-layer
 * data, and written by drag/keyboard as the same override.
 */
describe('settings nav width token (#1764)', () => {
  test('registered in both registries at <= 10rem, rendered into CSS defaults', () => {
    const expected = {
      group: 'Shell',
      name: '--settings-nav-width',
      label: 'Settings navigation width',
      type: 'length' as const,
      dark: '10rem',
      light: '10rem',
      min: 8,
      max: 20,
      step: 0.25,
      unit: 'rem',
    };
    expect(CLIENT_THEME_VARIABLES.find((entry) => entry.name === expected.name)).toEqual(expected);
    expect(THEME_VARIABLES.find((entry) => entry.name === expected.name)).toEqual(expected);

    const rendered = renderThemeDefaultsCss(THEME_VARIABLES);
    const rootBlock = rendered.slice(
      rendered.indexOf(':root {'),
      rendered.indexOf('\n}', rendered.indexOf(':root {')),
    );
    const declarations = new Map(
      [...rootBlock.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
        match[1],
        match[2]?.trim(),
      ]),
    );
    expect(declarations.get('--settings-nav-width')).toBe('10rem');
  });

  test('nav consumes the variable; labels truncate with the badge visible', () => {
    const html = renderToString(
      createElement(SettingsNav, {
        items: [
          {
            id: 'profiles',
            label: 'Profiles & themes',
            group: 'Look & layout',
            active: true,
            modifiedCount: 3,
            onSelect: () => {},
          },
        ],
        onWidthChange: () => {},
      }),
    );
    expect(html).toContain('w-(--settings-nav-width)');
    expect(html).toContain('min-w-0 flex-1 truncate text-start');
    expect(html).toContain('shrink-0 rounded-full');
    expect(html).toContain('aria-label="3 modified"');
    expect(html).toContain('aria-valuemin="8"');
    expect(html).toContain('aria-valuemax="20"');
    expect(html).toContain('aria-valuenow="10"');
  });

  test('drag/keyboard widths clamp to the registry range', () => {
    expect(resolveSettingsNavWidthRem(undefined)).toBe(10);
    expect(resolveSettingsNavWidthRem(12.5)).toBe(12.5);
    expect(resolveSettingsNavWidthRem(2)).toBe(8);
    expect(resolveSettingsNavWidthRem(99)).toBe(20);
    expect(resolveSettingsNavWidthRem('wide')).toBe(10);
  });

  test('override writes both modes, preserves other vars, reset removes it', () => {
    const before = {
      preset: 'midnight',
      dark: { '--background': 'black' },
      light: { '--background': 'white' },
    };
    const set = withSettingsNavWidthOverride(before, 12.5);
    expect(set).toEqual({
      preset: 'midnight',
      dark: { '--background': 'black', '--settings-nav-width': '12.5rem' },
      light: { '--background': 'white', '--settings-nav-width': '12.5rem' },
    });
    expect(withSettingsNavWidthOverride(set, null)).toEqual(before);
    expect(withSettingsNavWidthOverride(undefined, 9)).toEqual({
      dark: { '--settings-nav-width': '9rem' },
      light: { '--settings-nav-width': '9rem' },
    });
  });

  test('legacy px setting migrates: chosen width carries over, old default drops', () => {
    expect(migrateSettingKeys({ 'general.settingsNavWidth': 176 })).toEqual({});
    expect(migrateSettingKeys({ 'general.settingsNavWidth': 210 })).toEqual({
      'appearance.themeVars': {
        dark: { '--settings-nav-width': '15rem' },
        light: { '--settings-nav-width': '15rem' },
      },
    });
    // An explicit theme override already present wins per mode.
    expect(
      migrateSettingKeys({
        'general.settingsNavWidth': 210,
        'appearance.themeVars': { dark: { '--settings-nav-width': '11rem' }, light: {} },
      }),
    ).toEqual({
      'appearance.themeVars': {
        dark: { '--settings-nav-width': '11rem' },
        light: { '--settings-nav-width': '15rem' },
      },
    });
  });
});
