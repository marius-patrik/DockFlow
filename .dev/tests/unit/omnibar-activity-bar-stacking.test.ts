import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..', '..', '..');
const css = readFileSync(join(root, 'packages/client/src/index.css'), 'utf8');
const bar = readFileSync(
  join(root, 'packages/client/src/components/PinnedApps/part-02.tsx'),
  'utf8',
);
const omnibar = readFileSync(join(root, 'packages/client/src/components/Omnibar.tsx'), 'utf8');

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
    const rule = css.match(
      /\[data-pinned-surface="activity-bar-horizontal"\]\[data-rail-overflow\] \{([^}]*)\}/,
    );
    expect(rule?.[1]).toContain('overflow: visible');
    // No clipping rule may target the horizontal bar itself.
    expect(
      css.match(
        /\[data-pinned-surface="activity-bar-horizontal"\]\[data-rail-overflow="scroll"\]/g,
      ) ?? [],
    ).toEqual([]);
  });

  test('rail overflow scrolls/clips on the inner rail, not the bar', () => {
    expect(bar).toContain("railOverflow === 'scroll'");
    expect(bar).toContain('overflow-x-auto overflow-y-hidden');
    expect(bar).toContain("railOverflow === 'menu'");
  });

  test('dropdown stays at menu layer above floating windows (z-40)', () => {
    expect(omnibar).toContain("showDropdown && 'z-50'");
    expect(css).toContain('--dv-overlay-z-index: 40');
  });

  test('command (start) button sits left of the omnibar', () => {
    const horizontal = bar.slice(bar.indexOf('PinnedActivityBarHorizontal'));
    const start = horizontal.indexOf('activitybar-start-button');
    const omni = horizontal.indexOf('<ActivityBarOmnibar />');
    expect(start).toBeGreaterThan(-1);
    expect(omni).toBeGreaterThan(start);
  });
});
