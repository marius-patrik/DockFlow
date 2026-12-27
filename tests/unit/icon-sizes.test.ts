import { describe, expect, test } from 'bun:test';
import {
  ICON_SIZE_TOKEN_NAMES,
  ICON_SIZE_TOKENS,
  iconSizeVarsForBasePx,
  isIconSizeTokenName,
  LEGACY_ICON_SIZE_VAR_ALIASES,
  snapIconSizeToken,
} from '../../src/lib/icon-sizes';
import { migrateThemeVars } from '../../src/lib/migrate-theme-vars';
import { SETTING_DEFAULTS } from '../../src/lib/settings-defaults';
import { THEME_VARIABLES } from '../../src/lib/theme-registry';
import { THEME_VAR_ALIASES } from '../../src/lib/theme-var-aliases';

describe('icon sizes: at most three shared tokens', () => {
  test('exactly three tokens, unique and ascending', () => {
    expect(ICON_SIZE_TOKENS).toHaveLength(3);
    expect(new Set(ICON_SIZE_TOKEN_NAMES).size).toBe(3);
    const ratios = ICON_SIZE_TOKENS.map((token) => token.ratio);
    expect(ratios).toEqual([...ratios].sort((a, b) => a - b));
    for (const token of ICON_SIZE_TOKENS) {
      expect(token.defaultRem).toBe(token.ratio);
      expect(isIconSizeTokenName(token.name)).toBe(true);
    }
    expect(isIconSizeTokenName('--icon-size-xs')).toBe(false);
  });

  test('registry offers no icon-size variable beyond the three tokens', () => {
    const registered = THEME_VARIABLES.map((variable) => variable.name).filter((name) =>
      name.includes('icon-size'),
    );
    expect(new Set(registered)).toEqual(new Set(ICON_SIZE_TOKEN_NAMES));
  });

  test('legacy icon-size vars alias onto canonical tokens, unregistered', () => {
    const registered = new Set(THEME_VARIABLES.map((variable) => variable.name));
    for (const [legacy, canonical] of Object.entries(LEGACY_ICON_SIZE_VAR_ALIASES)) {
      expect(isIconSizeTokenName(canonical)).toBe(true);
      expect(registered.has(legacy)).toBe(false);
      expect(THEME_VAR_ALIASES[legacy]).toBe(canonical);
    }
  });

  test('saved legacy overrides migrate; explicit canonical value wins', () => {
    expect(
      migrateThemeVars({
        '--icon-size-xs': '0.75rem',
        '--icon-size-xl': '1.5rem',
        '--activitybar-icon-size': '20px',
        '--empty-state-icon-size': '40px',
        '--search-icon-size': '1rem',
      }),
    ).toEqual({
      '--icon-size-sm': '0.75rem',
      '--icon-size-lg': '1.5rem',
      '--icon-size': '1rem',
    });
    expect(
      migrateThemeVars({ '--icon-size-xs': '0.75rem', '--icon-size-sm': '0.875rem' }),
    ).toEqual({ '--icon-size-sm': '0.875rem' });
  });

  test('legacy pixel sizes snap to the nearest of the three tokens', () => {
    expect(snapIconSizeToken(8).id).toBe('sm');
    expect(snapIconSizeToken(12).id).toBe('sm');
    expect(snapIconSizeToken(14).id).toBe('sm');
    expect(snapIconSizeToken(16).id).toBe('md');
    expect(snapIconSizeToken(20).id).toBe('lg');
    expect(snapIconSizeToken(24).id).toBe('lg');
    expect(snapIconSizeToken(40).id).toBe('lg');
  });

  test('appearance.iconSize default is the medium token; vars derive by ratio', () => {
    const medium = ICON_SIZE_TOKENS.find((token) => token.id === 'md');
    expect(SETTING_DEFAULTS['appearance.iconSize']).toBe((medium?.defaultRem ?? 0) * 16);
    expect(iconSizeVarsForBasePx(16)).toEqual({
      '--icon-size-sm': '0.875rem',
      '--icon-size': '1rem',
      '--icon-size-lg': '1.25rem',
    });
    expect(iconSizeVarsForBasePx(20)['--icon-size']).toBe('1.25rem');
    // Clamped to the range settings.ts accepts for the setting.
    expect(iconSizeVarsForBasePx(4)['--icon-size']).toBe('0.625rem');
    expect(iconSizeVarsForBasePx(64)['--icon-size']).toBe('2rem');
  });
});
