import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { readSourceWithParts } from './read-source-with-parts';

/**
 * 2026-12-28: the layout editor is an actual tab, opening as a
 * floating window by default when layout edit mode is entered — not a
 * fixed portal overlay rendered by the shell.
 */
// PANEL_IDS lives in the leaf panel-ids module (split out of the
// registry); the registry re-exports it and carries the definitions.
const registry =
  readSourceWithParts('packages/client/src/lib/layout/panel-registry.ts') +
  readFileSync('packages/client/src/lib/layout/panel-ids.ts', 'utf8');
const shellLayout = readSourceWithParts('packages/client/src/components/ShellLayout.tsx');
const editPanel = readSourceWithParts('packages/client/src/components/ShellEditPanel.tsx');

describe('layout editor tab', () => {
  test('registered as a real Dockview panel', () => {
    expect(registry).toContain("  'layout',\n");
    expect(registry).toContain("titleKey: 'layoutEditor.title'");
    expect(registry).toContain("import('@/panels/LayoutEditorPanel')");
    expect(registry).toContain("layout: () => import('@/panels/LayoutEditorPanel')");
  });

  test('entering edit mode opens it floating, leaving closes it', () => {
    expect(shellLayout).toContain("openPanel('layout');");
    expect(shellLayout).toContain("floatPanelById('layout', { width: 400");
    expect(shellLayout).toContain("closePanelById('layout');");
    // No overlay rendering of the editor by the shell any more.
    expect(shellLayout).not.toContain('<ShellEditPanel />');
  });

  test('editor content fills its tab, no fixed portal overlay', () => {
    expect(editPanel).not.toContain('createPortal');
    expect(editPanel).not.toContain('fixed top-3');
    expect(editPanel).toContain('data-shell-edit-panel=""');
    expect(editPanel).toContain('flex h-full min-h-0 flex-col');
  });

  test("the editor's own tab bar is not the shell tab bar", () => {
    expect(shellLayout).toContain(
      "target.closest('.dv-groupview')?.querySelector('[data-panel-id=\"layout\"]')",
    );
  });
});
