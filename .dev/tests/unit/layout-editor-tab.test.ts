import { describe, expect, test } from 'bun:test';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';
import { tsStructure } from '../../scripts/ts-structure';
import { readSourceWithParts } from './read-source-with-parts';

/**
 * 2026-12-28: the layout editor is an actual tab, opening as a
 * floating window by default when layout edit mode is entered — not a
 * fixed portal overlay rendered by the shell. The panel registry
 * contract is the exact shipped panel ID set, layout editor included.
 */
// PANEL_IDS lives in the leaf panel-ids module (split out of the
// registry); the registry re-exports it and carries the definitions.
const registry = tsStructure(
  readSourceWithParts('packages/client/src/lib/layout/panel-registry.ts'),
);
const shellLayout = tsStructure(
  readSourceWithParts('packages/client/src/components/shell-layout-provider.tsx'),
);
const editPanel = tsStructure(readSourceWithParts('plugins/layout/components/ShellEditPanel.tsx'));

describe('layout editor tab', () => {
  test('registered as a real Dockview panel', () => {
    expect(PANEL_IDS).toContain('layout');
    expect(registry.stringProperties.titleKey).toContain('layoutEditor.title');
    expect(registry.calls).toContain(
      "import('@dockflow/plugin-layout/components/LayoutEditorPanel')",
    );
  });

  test('entering edit mode opens it floating, leaving closes it', () => {
    expect(shellLayout.calls).toContain("openPanel('layout')");
    expect(shellLayout.callArgs).toContain(
      "floatPanelById('layout', { width : 400, height : window.innerHeight - 24 })",
    );
    expect(shellLayout.calls).toContain("closePanelById('layout')");
    // No overlay rendering of the editor by the shell any more.
  });

  test('editor content fills its tab, no fixed portal overlay', () => {
    expect(editPanel.jsxUsages.some((usage) => usage.includes('data-shell-edit-panel=""'))).toBe(
      true,
    );
    expect(
      editPanel.stringLiterals.some((literal) =>
        literal.startsWith('flex h-full min-h-0 flex-col'),
      ),
    ).toBe(true);
  });

  test("the editor's own tab bar is not the shell tab bar", () => {
    expect(shellLayout.callArgs).toContain(
      "if(target.closest('.dv-groupview')?.querySelector('[data-panel-id=\"layout\"]'))",
    );
  });
});

describe('layout editor tab (panel set)', () => {
  test('registered as a real panel in the exact shipped panel set', () => {
    expect([...PANEL_IDS]).toEqual([
      'files',
      'git',
      'github',
      'flow',
      'data',
      'agent',
      'browser',
      'keychain',
      'document',
      'code',
      'image',
      'slide',
      'sheet',
      'illustrator',
      'terminal',
      'problems',
      'remote',
      'blender',
      'kicad',
      'cad',
      'music',
      'video',
      'settings',
      'layout',
      'appearance',
    ]);
    expect(new Set(PANEL_IDS).size).toBe(PANEL_IDS.length);
  });
});
