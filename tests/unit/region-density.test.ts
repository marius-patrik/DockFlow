import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  DENSITY_REGIONS,
  regionDensityKey,
  resolveRegionDensity,
} from '../../src/lib/density/resolve-region-density';
import { SETTING_DEFAULTS } from '../../src/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '../../src/lib/theme-stack';

const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../../settings.json', import.meta.url), 'utf8');

describe('per-region density (§B)', () => {
  test('regions and keys', () => {
    expect([...DENSITY_REGIONS]).toEqual(['sidebar', 'titlebar', 'statusbar', 'main']);
    expect(DENSITY_REGIONS.map(regionDensityKey)).toEqual([
      'appearance.densitySidebar',
      'appearance.densityTitlebar',
      'appearance.densityStatusbar',
      'appearance.densityMain',
    ]);
  });

  test('resolution: explicit wins, junk inherits', () => {
    for (const value of ['compact', 'comfortable', 'spacious'] as const) {
      expect(resolveRegionDensity(value)).toBe(value);
    }
    for (const junk of ['inherit', 'default', '', 42, null, undefined, {}]) {
      expect(resolveRegionDensity(junk)).toBe('inherit');
    }
  });

  test('schema, defaults and theme-managed membership', () => {
    for (const region of DENSITY_REGIONS) {
      const key = regionDensityKey(region);
      expect(settings).toContain(`"key": "${key}"`);
      expect(SETTING_DEFAULTS[key]).toBe('inherit');
      expect(THEME_MANAGED_KEYS).toContain(key);
    }
  });

  test('CSS: every region × preset scoped to its container, after surfaces', () => {
    const selectors: Record<string, string> = {
      sidebar: '[data-shell-region-container="sidebar"]',
      titlebar: '[data-shell-region-container="titlebar"]',
      statusbar: '[data-shell-region-container="statusbar"]',
      main: '.dockflow-main-card',
    };
    const surfaceAt = css.indexOf('html[data-density-chat="spacious"]');
    for (const region of DENSITY_REGIONS) {
      for (const preset of ['compact', 'comfortable', 'spacious']) {
        const selector = `html[data-density-region-${region}="${preset}"] ${selectors[region]} {`;
        const at = css.indexOf(selector);
        expect(at).toBeGreaterThan(surfaceAt);
        const block = css.slice(at, css.indexOf('}', at));
        expect(block).toContain('--density-row-height:');
        expect(block).toContain('--density-control-height:');
        // Bar geometry stays global: no bar-height rewrite per region.
        expect(block).not.toContain('--titlebar-height:');
        expect(block).not.toContain('--statusbar-height:');
      }
    }
    // Compact sidebar rows are tighter than spacious main rows.
    const compact = css.slice(css.indexOf('html[data-density-region-sidebar="compact"]'));
    const spacious = css.slice(css.indexOf('html[data-density-region-main="spacious"]'));
    expect(compact).toContain('--density-row-height: 1.75rem;');
    expect(spacious).toContain('--density-row-height: 2.375rem;');
  });
});
