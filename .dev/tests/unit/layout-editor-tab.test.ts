import { describe, expect, test } from 'bun:test';
import { PANEL_IDS } from '../../../packages/client/src/lib/layout/panel-ids';
import { tsStructure } from '../../scripts/ts-structure';
import { readSourceWithParts } from './read-source-with-parts';

/**
 * Issue #1859: the Layout editor is a view of the one Settings app,
 * not its own tab. Entering shell layout edit mode opens the Settings
 * app at its Layout editor view (floating when it was not already
 * open); leaving edit mode closes it only when edit mode opened it.
 * Legacy `layout`/`appearance` tabs restore as that same app.
 */
const registry = tsStructure(
  readSourceWithParts('packages/client/src/lib/layout/panel-registry.ts'),
);
const shellLayout = tsStructure(
  readSourceWithParts('packages/client/src/components/shell-layout-provider.tsx'),
);
const editPanel = tsStructure(readSourceWithParts('plugins/layout/components/ShellEditPanel.tsx'));
const settingsPanel = tsStructure(
  readSourceWithParts('plugins/preferences/components/SettingsPanel.tsx'),
);

describe('layout editor view in the one Settings app', () => {
  test('no separate layout/appearance panels are registered', () => {
    expect(PANEL_IDS).toContain('settings');
    const panelIds: readonly string[] = PANEL_IDS;
    expect(
      panelIds.filter((id) => id === 'settings' || id === 'appearance' || id === 'layout'),
    ).toEqual(['settings']);
    expect(
      (registry.stringProperties.titleKey ?? []).filter(
        (key) => key === 'layoutEditor.title' || key === 'appearance',
      ),
    ).toEqual([]);
  });

  test('legacy layout/appearance tabs restore as the Settings app', () => {
    // Loader chains register-preferences-host first, then imports the
    // one Settings app panel.
    expect(registry.stringLiterals).toContain(
      '@dockflow/plugin-preferences/components/SettingsPanel',
    );
    expect(registry.stringLiterals).toContain('layout-editor');
    expect(registry.stringLiterals).toContain('appearance');
  });

  test('entering edit mode opens Settings at the Layout editor view', () => {
    expect(shellLayout.calls).toContain("requestSettingsTab('layout-editor')");
    expect(shellLayout.calls).toContain("openPanel('settings')");
    expect(shellLayout.callArgs).toContain(
      "floatPanelById('settings', { width : 760, height : window.innerHeight - 24 })",
    );
    // Leaving edit mode closes only an app edit mode itself opened.
    expect(shellLayout.calls).toContain("closePanelById('settings')");
    expect(shellLayout.calls.filter((call) => call === "openPanel('layout')")).toEqual([]);
  });

  test('the Settings app renders the layout editor view', () => {
    expect(settingsPanel.jsxUsages.some((usage) => usage.includes('LayoutEditorView'))).toBe(true);
    expect(settingsPanel.stringLiterals).toContain('layout-editor');
  });

  test('editor content fills its view, no fixed portal overlay', () => {
    expect(editPanel.jsxUsages.some((usage) => usage.includes('data-shell-edit-panel=""'))).toBe(
      true,
    );
    expect(
      editPanel.stringLiterals.some((literal) =>
        literal.startsWith('flex h-full min-h-0 flex-col'),
      ),
    ).toBe(true);
  });

  test("the Settings app's own tab bar is not the shell tab bar", () => {
    expect(shellLayout.callArgs).toContain(
      "if(target.closest('.dv-groupview')?.querySelector('[data-panel-id=\"settings\"]'))",
    );
  });
});
