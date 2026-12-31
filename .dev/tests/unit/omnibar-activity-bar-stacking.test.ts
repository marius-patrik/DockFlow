import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCss } from '../../scripts/css-rules';
import { tsStructure } from '../../scripts/ts-structure';

const root = join(import.meta.dir, '..', '..', '..');
const sheet = parseCss(readFileSync(join(root, 'packages/client/src/index.css'), 'utf8'));
const bar = readFileSync(
  join(root, 'packages/client/src/components/PinnedApps/pinned-activity-bar-horizontal.tsx'),
  'utf8',
);

/**
 * Regression (2026-12-28 screenshot): typing in the bottom
 * activity-bar omnibar showed only a sliver of the suggestions
 * dropdown above the pill — the bar's rail-overflow mode clipped it
 * (`overflow: hidden` in menu mode, `overflow-x: auto` in scroll
 * mode, which also clips vertically). The dropdown is menu-layer
 * z-50 and opens out of the bar, so the bar must never clip it;
 * rail overflow belongs on the inner rail element.
 */
describe('activity-bar omnibar stacking', () => {
  test('horizontal activity bar never clips the omnibar dropdown', () => {
    expect(
      sheet.declaration(
        '[data-pinned-surface="activity-bar-horizontal"][data-rail-overflow]',
        'overflow',
      ),
    ).toBe('visible');
    // No clipping rule may target the horizontal bar itself.
    const clipping = sheet.rules.filter(
      (rule) =>
        rule.selector.includes('[data-pinned-surface="activity-bar-horizontal"]') &&
        ['hidden', 'auto', 'scroll'].includes(rule.declarations.overflow ?? ''),
    );
    expect(clipping).toEqual([]);
  });

  test('dropdown stays above floating windows (overlay z-40)', () => {
    expect(sheet.customProperties.get('--dv-overlay-z-index')).toBe('40');
  });

  test('command (start) button sits left of the omnibar', () => {
    const usages = tsStructure(bar).jsxUsages;
    const start = usages.findIndex((usage) => usage.includes('activitybar-start-button'));
    const omni = usages.findIndex(
      (usage, index) => index > start && usage.startsWith('ActivityBarOmnibar'),
    );
    expect(start).toBeGreaterThanOrEqual(0);
    expect(omni).toBeGreaterThan(start);
  });
});
