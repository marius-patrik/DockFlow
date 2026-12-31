import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Verdict group A: menu rows (account menu, Edit > Select all) clipped
 * at the viewport edge. A popup height cap must never exceed the
 * Base UI --available-height: a plain vh cap taller than the space
 * left below/above the anchor pushes bottom rows off-screen instead
 * of scrolling inside the available height. Assertions run over the
 * parsed module structure (string literals), not source snippets.
 */
const MENU_FILES = [
  'packages/client/src/components/toolbar-items.tsx',
  'packages/client/src/components/GlobalToolbar.tsx',
  'packages/client/src/components/panel-status-element.tsx',
  'packages/client/src/components/notifications-status-element.tsx',
  'packages/client/src/components/context-menu/context-submenu.tsx',
  'packages/client/src/components/GlobalContextMenu.tsx',
];

describe('menu available height', () => {
  test('every vh menu height cap is also capped by --available-height', () => {
    const caps: string[] = [];
    for (const file of MENU_FILES) {
      const { stringLiterals } = tsStructure(readFileSync(file, 'utf8'));
      for (const literal of stringLiterals) {
        for (const match of literal.matchAll(/max-h-\[[^\]]*vh[^\]]*\]/g)) {
          caps.push(match[0]);
        }
      }
    }
    expect(caps.length).toBeGreaterThan(0);
    expect(caps.filter((cap) => !cap.includes('var(--available-height)'))).toEqual([]);
  });

  test('account identity rows truncate inside the fixed menu width', () => {
    const { jsxUsages } = tsStructure(
      readFileSync('packages/client/src/components/AuthControls/part-01.tsx', 'utf8'),
    );
    // Name, email and sync status each ellipsise instead of clipping
    // at the --account-menu-width edge (popup hides x-overflow):
    // a truncating name row, two truncating muted rows (email and
    // the role=status sync row), inside a min-w-0 grid.
    expect(jsxUsages).toContain('span className="truncate font-medium"');
    expect(
      jsxUsages.filter(
        (usage) => usage === 'span className="truncate text-xs text-muted-foreground"',
      ).length,
    ).toBe(1);
    expect(jsxUsages).toContain(
      'span className="truncate text-xs text-muted-foreground" role="status"',
    );
    expect(jsxUsages.some((usage) => usage.includes('grid min-w-0'))).toBe(true);
  });
});
