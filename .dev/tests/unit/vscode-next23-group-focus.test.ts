import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { editorGroupFocusIndex } from '@dockflow/plugin-code/functions/editor-group-focus';
import { VSCODE_COMMAND_ALIASES } from '@dockflow/plugin-code/functions/vscode-command-aliases';
import { parse as parseYaml } from 'yaml';

const ORDINALS = ['Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];

function overrides(path: string): Record<string, string> {
  const doc = path.endsWith('.yaml')
    ? (parseYaml(readFileSync(path, 'utf8')) as {
        settings: Record<string, Record<string, string>>;
      })
    : (JSON.parse(readFileSync(path, 'utf8')) as {
        settings: Record<string, Record<string, string>>;
      });
  return doc.settings['keybindings.overrides'] ?? {};
}

describe('vscode next23 editor-group focus (§16/§30)', () => {
  test('focus index resolves numbered and last groups, rejects missing', () => {
    expect(editorGroupFocusIndex(3, 1)).toBe(0);
    expect(editorGroupFocusIndex(3, 3)).toBe(2);
    expect(editorGroupFocusIndex(3, 'last')).toBe(2);
    expect(editorGroupFocusIndex(1, 'last')).toBe(0);
    expect(editorGroupFocusIndex(3, 4)).toBe(-1);
    expect(editorGroupFocusIndex(0, 1)).toBe(-1);
    expect(editorGroupFocusIndex(0, 'last')).toBe(-1);
    expect(editorGroupFocusIndex(3, 0)).toBe(-1);
    expect(editorGroupFocusIndex(3, 1.5)).toBe(-1);
  });

  test('aliases exist for second..eighth and last editor group', () => {
    const byId = new Map(VSCODE_COMMAND_ALIASES.map((alias) => [alias.id, alias]));
    ORDINALS.forEach((name, i) => {
      const alias = byId.get(`workbench.action.focus${name}EditorGroup`);
      expect(alias?.targetId).toBe(`view.focus-group-${i + 2}`);
      expect(alias?.label).toBe(`Focus ${name} Editor Group`);
    });
    expect(byId.get('workbench.action.focusLastEditorGroup')?.targetId).toBe(
      'view.focus-last-group',
    );
  });

  test('VS Code keymap binds mod+1..9 to group focus, yaml=json', () => {
    const yamlMap = overrides('.data/resourcepacks/vscode/profiles/keybindings.yaml');
    const jsonMap = overrides('.data/resourcepacks/vscode/profiles/vscode-keybindings.json');
    expect(yamlMap['workbench.action.focusFirstEditorGroup']).toBe('mod+1');
    ORDINALS.forEach((name, i) => {
      const id = `workbench.action.focus${name}EditorGroup`;
      expect(yamlMap[id]).toBe(`mod+${i + 2}`);
      expect(jsonMap[id]).toBe(`mod+${i + 2}`);
    });
    expect(yamlMap['workbench.action.focusLastEditorGroup']).toBe('mod+9');
    expect(jsonMap['workbench.action.focusLastEditorGroup']).toBe('mod+9');
  });
});
