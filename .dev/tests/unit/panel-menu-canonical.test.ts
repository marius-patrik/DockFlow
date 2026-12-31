import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tsStructure } from '../../scripts/ts-structure';

const structure = (relative: string) =>
  tsStructure(readFileSync(path.join(import.meta.dir, '../../..', relative), 'utf8'));

/**
 * Verdict group B: the tab list and the panel picker are one
 * canonical menu. Both surfaces (and the empty edge-area picker)
 * derive from PanelMenuContent; no surface hand-rolls its own menu
 * content, width or row rendering again. Parsed JSX structure, not
 * source snippets.
 */
describe('canonical panel menu', () => {
  test('tab list, new-tab picker and edge hint derive from PanelMenuContent', () => {
    const groupHeader = structure('packages/client/src/components/GroupHeaderActions.tsx');
    const edgeHint = structure('packages/client/src/components/EdgeAreaEmptyHint.tsx');
    expect(groupHeader.jsxUsages.filter((tag) => tag.startsWith('PanelMenuContent'))).toHaveLength(
      2,
    );
    expect(edgeHint.jsxUsages.some((tag) => tag.startsWith('PanelMenuContent'))).toBe(true);
    for (const surface of [groupHeader, edgeHint]) {
      // Each surface owns exactly the menu shell + trigger; the
      // content and rows are PanelMenuContent's alone.
      expect(surface.jsxTags.filter((tag) => tag.startsWith('DropdownMenu'))).toEqual([
        'DropdownMenu',
        'DropdownMenuTrigger',
      ]);
      expect(surface.stringLiterals.filter((value) => /^w-\d+$/.test(value))).toEqual([]);
    }
  });

  test('panel picker is a section of the canonical menu, not a renderer', () => {
    const picker = structure('packages/client/src/components/PanelPickerItems.tsx');
    expect(picker.identifiers).toContain('panelPickerSection');
    // The picker builds section data; its only rendered element is
    // each panel's icon — rows render in PanelMenuContent.
    expect(picker.jsxTags).toEqual(['Icon']);
  });
});
