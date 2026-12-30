import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';
import { readSourceWithParts } from './read-source-with-parts';

/**
 * 2026-12-28: the layout editor is an actual tab, opening as a
 * floating window by default when layout edit mode is entered — not a
 * fixed portal overlay rendered by the shell. The panel registry
 * contract is the exact shipped panel ID set, layout editor included.
 */
// PANEL_IDS lives in the leaf panel-ids module (split out of the
// registry); the registry re-exports it and carries the definitions.
const registry =
  readSourceWithParts('packages/client/src/lib/layout/panel-registry.ts') +
  readFileSync('packages/lib/src/panel-ids.ts', 'utf8');
const shellLayout = readSourceWithParts('packages/client/src/components/ShellLayout.tsx');
const editPanel = readSourceWithParts('plugins/layout/components/ShellEditPanel.tsx');

describe('layout editor tab', () => {
  test('registered as a real Dockview panel', () => {
    expect(registry).toContain("  'layout',\n");
    expect(registry).toContain("titleKey: 'layoutEditor.title'");
    expect(registry).toContain("import('@dockflow/plugin-layout/components/LayoutEditorPanel')");
  });

  test('entering edit mode opens it floating, leaving closes it', () => {
    expect(shellLayout).toContain("openPanel('layout');");
    expect(shellLayout).toContain("floatPanelById('layout', { width: 400");
    expect(shellLayout).toContain("closePanelById('layout');");
    // No overlay rendering of the editor by the shell any more.
  });

  test('editor content fills its tab, no fixed portal overlay', () => {
    expect(editPanel).toContain('data-shell-edit-panel=""');
    expect(editPanel).toContain('flex h-full min-h-0 flex-col');
  });

  test("the editor's own tab bar is not the shell tab bar", () => {
    expect(shellLayout).toContain(
      "target.closest('.dv-groupview')?.querySelector('[data-panel-id=\"layout\"]')",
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
