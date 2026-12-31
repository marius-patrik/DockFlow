import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Verdict group A: menu rows clipped at the viewport edge. A popup
 * height cap must never exceed the Base UI --available-height, and
 * never be a hardcoded vh. Parsed string literals (class names),
 * not source snippets.
 */
const MENU_FILES = [
  'packages/client/src/components/toolbar-items.tsx',
  'packages/client/src/components/toolbar-dropdown-items.tsx',
  'packages/client/src/components/toolbar-menubar-items.tsx',
  'packages/client/src/components/GlobalToolbar.tsx',
  'packages/client/src/components/GlobalToolbar-toolbar-button.tsx',
  'packages/client/src/components/GlobalToolbar-toolbar-row.tsx',
  'packages/client/src/components/panel-status-element.tsx',
  'packages/client/src/components/notifications-status-element.tsx',
  'packages/client/src/components/context-menu/context-submenu.tsx',
];

describe('menu available height', () => {
  test('menu height caps use --available-height, never a hardcoded vh', () => {
    for (const file of MENU_FILES) {
      const literals = tsStructure(readFileSync(file, 'utf8')).stringLiterals;
      const caps = literals.flatMap((value) => value.match(/max-h-\S+/g) ?? []);
      expect(caps.length).toBeGreaterThan(0);
      expect(caps.filter((cap) => cap.includes('vh'))).toEqual([]);
      expect(caps).toContain('max-h-(--available-height)');
    }
  });

  test('account identity rows truncate inside the fixed menu width', () => {
    const literals = tsStructure(
      readFileSync('packages/client/src/components/AuthControls/part-01.tsx', 'utf8'),
    ).stringLiterals;
    expect(literals).toContain('truncate font-medium');
    expect(literals).toContain(
      'truncate text-(length:--account-detail-font-size) text-muted-foreground',
    );
    expect(literals).toContain('truncate text-xs text-muted-foreground');
    expect(literals.some((value) => value.startsWith('grid min-w-0'))).toBe(true);
  });
});
