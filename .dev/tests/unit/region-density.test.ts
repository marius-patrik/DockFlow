import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { regionDensityKey } from '../../../packages/client/src/lib/density/region-density-key';
import {
  DENSITY_REGIONS,
  resolveRegionDensity,
} from '../../../packages/client/src/lib/density/resolve-region-density';
import { SETTING_DEFAULTS } from '../../../packages/client/src/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '../../../packages/client/src/lib/theme-stack';
import { parseCss } from '../../scripts/css-rules';

const css = parseCss(
  readFileSync(new URL('../../../packages/client/src/index.css', import.meta.url), 'utf8'),
);
const settings = parseYaml<{
  sections: { fields: { key: string }[] }[];
}>(readFileSync(new URL('../../../settings.yaml', import.meta.url), 'utf8'));
const settingKeys = settings.sections.flatMap((section) =>
  section.fields.map((field) => field.key),
);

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
      expect(settingKeys).toContain(key);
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
    const surfaceAt = css.rules.findIndex((rule) =>
      rule.selector.includes('data-density-agent="spacious"'),
    );
    expect(surfaceAt).toBeGreaterThan(-1);
    for (const region of DENSITY_REGIONS) {
      for (const preset of ['compact', 'comfortable', 'spacious']) {
        const selector = `html[data-density-region-${region}="${preset}"] ${selectors[region]}`;
        const at = css.rules.findIndex((rule) => rule.selectors.includes(selector));
        expect(at).toBeGreaterThan(surfaceAt);
        expect(css.declaration(selector, '--density-row-height')).toBeDefined();
        expect(css.declaration(selector, '--density-control-height')).toBeDefined();
      }
    }
    // Compact sidebar rows are tighter than spacious main rows.
    expect(
      css.declaration(
        'html[data-density-region-sidebar="compact"] [data-shell-region-container="sidebar"]',
        '--density-row-height',
      ),
    ).toBe('1.75rem');
    expect(
      css.declaration(
        'html[data-density-region-main="spacious"] .dockflow-main-card',
        '--density-row-height',
      ),
    ).toBe('2.375rem');
  });
});
