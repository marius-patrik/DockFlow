import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (relative: string) =>
  readFileSync(path.join(import.meta.dir, '../../..', relative), 'utf8');

/**
 * Verdict group C: apps button/search not symmetrical. Both controls
 * derive from the activity bar's one buttonSize definition (compact
 * included): the horizontal search field takes exactly that height,
 * the vertical search button exactly that box and icon size.
 */
describe('apps/search symmetry', () => {
  test('pinned surface passes its one buttonSize to search in both orientations', () => {
    const vertical = read('packages/client/src/components/PinnedApps/pinned-activity-bar.tsx');
    expect(vertical).toContain('orientation="vertical"');
    expect(vertical).toContain('controlSize={buttonSize}');
    expect(vertical).toContain('iconSize={compact ? 16 : 20}');
    const horizontal = read(
      'packages/client/src/components/PinnedApps/pinned-activity-bar-horizontal.tsx',
    );
    expect(horizontal).toContain('<ActivityBarOmnibar controlSize={buttonSize} />');
    // Apps/start icon follows the same compact icon size as pinned apps.
    expect(horizontal).toContain('<LayoutGrid size={compact ? 16 : 20} animateOnHover />');
  });

  test('search sizes from controlSize, not a second height definition', () => {
    const bar = read('packages/client/src/components/Omnibar-omnibar-bar.tsx');
    expect(bar).toContain("controlSize ?? 'var(--chrome-element-height)'");
    const omnibar = read('packages/client/src/components/activity-bar-omnibar.tsx');
    expect(omnibar).toContain("width: controlSize ?? 'var(--activitybar-button-size)'");
    expect(omnibar).toContain('<Search size={iconSize ?? 20} animateOnHover />');
  });
});
