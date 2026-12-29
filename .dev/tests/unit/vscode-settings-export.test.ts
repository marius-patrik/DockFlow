import { describe, expect, test } from 'bun:test';
import { parseVscodeSettings } from '../../../packages/client/src/lib/import-migrate/parse-vscode-settings';
import { serializeVscodeSettings } from '../../../packages/client/src/lib/import-migrate/serialize-vscode-settings';
import { vscodeKeyForDockflowKey } from '../../../packages/client/src/lib/import-migrate/vscode-settings-key-map';
import { SETTING_DEFAULTS } from '../../../packages/client/src/lib/settings-defaults';

describe('VS Code settings export (row 45)', () => {
  test('key mapping: renamed, shared and dockflow-namespaced', () => {
    expect(vscodeKeyForDockflowKey('editor.minimap')).toBe('editor.minimap.enabled');
    expect(vscodeKeyForDockflowKey('terminal.fontSize')).toBe('terminal.integrated.fontSize');
    expect(vscodeKeyForDockflowKey('editor.fontSize')).toBe('editor.fontSize');
    expect(vscodeKeyForDockflowKey('appearance.sidebarWidth')).toBe(
      'dockflow.appearance.sidebarWidth',
    );
    expect(vscodeKeyForDockflowKey('general.language')).toBe('dockflow.general.language');
  });

  test('exports present values under VS Code names, sorted', () => {
    const result = serializeVscodeSettings({
      'editor.fontSize': 15,
      'editor.minimap': false,
      'appearance.sidebarWidth': 320,
      'not.a.real.key': 'dropped',
    });
    expect(result.document).toEqual({
      'dockflow.appearance.sidebarWidth': 320,
      'editor.fontSize': 15,
      'editor.minimap.enabled': false,
    });
    expect(result.exported).toEqual(['editor.fontSize', 'editor.minimap.enabled']);
    expect(result.dockflowNamespaced).toEqual(['dockflow.appearance.sidebarWidth']);
    expect(JSON.parse(result.text)).toEqual(result.document);
  });

  test('omitDefaults is opt-in; rulers export as numbers', () => {
    const result = serializeVscodeSettings({ 'editor.rulers': ['80', '120'] });
    expect(result.document['editor.rulers']).toEqual([80, 120]);
    const sparse = serializeVscodeSettings(
      {
        'editor.fontSize': SETTING_DEFAULTS['editor.fontSize'],
        'editor.tabSize': 8,
      },
      { omitDefaults: true },
    );
    expect(sparse.document).toEqual({ 'editor.tabSize': 8 });
  });

  test('import → export round-trips losslessly incl. unknown keys', () => {
    const original = {
      'editor.fontSize': 15,
      'editor.minimap.enabled': false,
      'terminal.integrated.fontSize': 12,
      'workbench.colorTheme': 'Default Dark Modern',
      'someExtension.setting': { nested: [1, 2] },
      '[typescript]': { 'editor.tabSize': 2 },
      'dockflow.appearance.sidebarWidth': 320,
    };
    const imported = parseVscodeSettings(JSON.stringify(original), {});
    if (!imported) throw new Error('expected import');
    expect(imported.patch).toEqual({
      'editor.fontSize': 15,
      'editor.minimap': false,
      'terminal.fontSize': 12,
      'appearance.sidebarWidth': 320,
    });
    expect(imported.preserved).toEqual({
      'workbench.colorTheme': 'Default Dark Modern',
      'someExtension.setting': { nested: [1, 2] },
      '[typescript]': { 'editor.tabSize': 2 },
    });
    const exported = serializeVscodeSettings(imported.patch, {
      preserved: imported.preserved,
    });
    expect(exported.document).toEqual(original);
    expect(exported.preserved).toEqual([
      '[typescript]',
      'someExtension.setting',
      'workbench.colorTheme',
    ]);
  });

  test('export → import round-trips Dockflow values (seeded property)', () => {
    // Seeded RNG: replayable property over random setting subsets.
    let seed = 41;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const keys = Object.keys(SETTING_DEFAULTS).filter(
      (key) =>
        ['string', 'number', 'boolean'].includes(typeof SETTING_DEFAULTS[key]) &&
        key !== 'editor.fontLigatures',
    );
    for (let round = 0; round < 25; round++) {
      const values: Record<string, unknown> = {};
      for (let i = 0; i < 12; i++) {
        const key = keys[Math.floor(random() * keys.length)];
        if (!key) continue;
        const fallback = SETTING_DEFAULTS[key];
        values[key] =
          typeof fallback === 'number'
            ? Math.floor(random() * 100) + 1
            : typeof fallback === 'boolean'
              ? random() > 0.5
              : `value-${Math.floor(random() * 1000)}`;
      }
      const exported = serializeVscodeSettings(values);
      const imported = parseVscodeSettings(exported.text, {});
      if (!imported) throw new Error('expected import');
      expect(imported.patch).toEqual(values);
    }
  });
});
