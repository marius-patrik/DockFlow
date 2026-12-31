import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const read = (relative: string) =>
  readFileSync(path.join(import.meta.dir, '../../..', relative), 'utf8');

/**
 * Verdict group B: the tab list and the panel picker are one
 * canonical menu. Both surfaces (and the empty edge-area picker)
 * derive from PanelMenuContent; no surface hand-rolls its own menu
 * content, width or row rendering again.
 */
describe('canonical panel menu', () => {
  test('tab list, new-tab picker and edge hint derive from PanelMenuContent', () => {
    const groupHeader = read('packages/client/src/components/GroupHeaderActions.tsx');
    const edgeHint = read('packages/client/src/components/EdgeAreaEmptyHint.tsx');
    // Tab list + new-tab picker: two derivations in GroupHeaderActions.
    expect(groupHeader.match(/<PanelMenuContent/g)?.length).toBe(2);
    expect(edgeHint).toContain('<PanelMenuContent');
    // No second menu definition: neither surface renders raw dropdown
    // content/items or its own menu width.
    for (const source of [groupHeader, edgeHint]) {
      expect(source).not.toContain('DropdownMenuContent');
      expect(source).not.toContain('DropdownMenuItem');
      expect(source).not.toMatch(/className="w-\d+"/);
    }
  });

  test('panel picker is a section of the canonical menu, not a renderer', () => {
    const picker = read('packages/client/src/components/PanelPickerItems.tsx');
    expect(picker).toContain('panelPickerSection');
    expect(picker).not.toContain('DropdownMenuItem');
  });
});
