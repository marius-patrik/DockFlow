import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tsStructure } from '../../scripts/ts-structure';

const structure = (relative: string) =>
  tsStructure(readFileSync(path.join(import.meta.dir, '../../..', relative), 'utf8'));

/**
 * Verdict group C: apps button/search not symmetrical. Both controls
 * derive from the activity bar's one buttonSize definition (compact
 * included): the horizontal search field takes exactly that height,
 * the vertical search button exactly that box and icon size.
 * Asserted on parsed JSX wiring (PLAN 34), not source snippets.
 */
describe('apps/search symmetry', () => {
  test('pinned surface passes its one buttonSize to search in both orientations', () => {
    const vertical = structure('packages/client/src/components/PinnedApps/pinned-activity-bar.tsx');
    expect(vertical.jsxUsages).toContain(
      'ActivityBarOmnibar orientation="vertical" controlSize={buttonSize} iconSize={compact ? 16 : 20}',
    );
    const horizontal = structure(
      'packages/client/src/components/PinnedApps/pinned-activity-bar-horizontal.tsx',
    );
    expect(horizontal.jsxUsages).toContain('ActivityBarOmnibar controlSize={buttonSize}');
    // Apps/start icon follows the same compact icon size as pinned apps.
    expect(horizontal.jsxUsages).toContain('LayoutGrid size={compact ? 16 : 20} animateOnHover');
  });

  test('search sizes from controlSize, not a second height definition', () => {
    const field = structure(
      'packages/client/src/components/Omnibar-activity-bar-omnibar-field.tsx',
    );
    expect(field.jsxUsages).toContain(
      'OmnibarBar variant="activity-bar" controlSize={controlSize}',
    );
    const bar = structure('packages/client/src/components/Omnibar-omnibar-bar.tsx');
    const barDivs = bar.jsxUsages.filter((usage) => usage.includes('data-omnibar-bar={variant}'));
    expect(barDivs).toHaveLength(2);
    for (const div of barDivs) {
      expect(div).toContain(
        "height : variant === 'activity-bar' ?(controlSize ?? 'var(--chrome-element-height)') : undefined",
      );
    }
    const omnibar = structure('packages/client/src/components/activity-bar-omnibar.tsx');
    expect(omnibar.jsxUsages).toContain('Search size={iconSize ?? 20} animateOnHover');
    expect(omnibar.jsxUsages).toContain(
      'ActivityBarOmnibarField inSidebar={inSidebar} controlSize={controlSize}',
    );
    expect(omnibar.stringLiterals).toContain('var(--activitybar-button-size)');
    expect(omnibar.identifiers).toContain('controlSize');
  });
});
