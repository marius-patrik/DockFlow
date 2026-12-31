import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { EDITOR_ACTION_COMMANDS } from '@dockflow/plugin-code/functions/editor-actions';
import { parse as parseYaml } from 'yaml';
import { clearContextKeys } from '@/lib/keybinding-when/clear-context-keys';
import { setContextKey } from '@/lib/keybinding-when/set-context-key';
import {
  bindingFor,
  bindingFromEvent,
  handleBinding,
  setBindingOverrides,
  setWhenClauseOverrides,
} from '@/lib/keybindings';
import { normalizeVscodeKey } from '@/lib/keybindings-json/normalize-vscode-key';
import { registerCommand } from '@/lib/register-command';

const YAML_PATH = '.data/resourcepacks/vscode/profiles/keybindings.yaml';
const JSON_PATH = '.data/resourcepacks/vscode/profiles/vscode-keybindings.json';

type KeymapDoc = { settings: Record<string, Record<string, string>> };

function keymap(path: string): KeymapDoc['settings'] {
  const doc = path.endsWith('.yaml')
    ? (parseYaml(readFileSync(path, 'utf8')) as KeymapDoc)
    : (JSON.parse(readFileSync(path, 'utf8')) as KeymapDoc);
  return doc.settings;
}

const EXPECTED: Record<string, string> = {
  'editor.action.copyLinesUpAction': 'alt+shift+arrowup',
  'editor.action.moveLinesUpAction': 'alt+arrowup',
  'editor.action.blockComment': 'alt+shift+a',
  'editor.action.insertLineAfter': 'mod+enter',
  'editor.action.insertLineBefore': 'mod+shift+enter',
  'editor.fold': 'mod+shift+[',
  'editor.unfold': 'mod+shift+]',
  'editor.action.indentLines': 'mod+]',
  'editor.action.outdentLines': 'mod+[',
  'editor.action.trimTrailingWhitespace': 'mod+k mod+x',
  'editor.action.formatSelection': 'mod+k mod+f',
  'actions.find': 'mod+f',
  'editor.action.startFindReplaceAction': 'mod+h',
  'editor.action.toggleWordWrap': 'alt+z',
  // Canonical modifier/key names: the shell matcher produces
  // alt+shift+f / alt+arrowleft from real key events, so the profile
  // must spell bindings that way or they never dispatch.
  'editor.action.formatDocument': 'alt+shift+f',
  'editor.action.copyLinesDownAction': 'alt+shift+arrowdown',
  'workbench.action.navigateBack': 'alt+arrowleft',
  'workbench.action.navigateForward': 'alt+arrowright',
};

describe('vscode next26 editor long-tail keys (§16)', () => {
  test('yaml and json keymaps bind the editor defaults identically', () => {
    const yaml = keymap(YAML_PATH);
    const json = keymap(JSON_PATH);
    expect(yaml['keybindings.overrides']).toEqual(json['keybindings.overrides'] ?? {});
    expect(yaml['keybindings.whenClauses']).toEqual(json['keybindings.whenClauses'] ?? {});
    for (const [id, binding] of Object.entries(EXPECTED)) {
      expect(yaml['keybindings.overrides']?.[id]).toBe(binding);
    }
    expect(yaml['keybindings.whenClauses']).toEqual(
      expect.objectContaining({
        'editor.action.insertLineAfter': 'editorTextFocus',
        'actions.find': 'editorTextFocus',
        'editor.action.startFindReplaceAction': 'editorTextFocus',
      }),
    );
  });

  test('every bound editor id is a registered editor command', () => {
    const editor = new Set(EDITOR_ACTION_COMMANDS.map(([id]) => id));
    // Registered separately in shell-view-commands (setting flip).
    editor.add('editor.action.toggleWordWrap');
    for (const id of Object.keys(EXPECTED)) {
      if (id.startsWith('workbench.')) continue;
      expect(editor.has(id)).toBe(true);
    }
  });

  test('every profile binding is spelled the way the matcher produces it', () => {
    const overrides = keymap(YAML_PATH)['keybindings.overrides'] ?? {};
    for (const binding of Object.values(overrides)) {
      if (!binding) continue;
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const altShiftF = {
      key: 'F',
      code: 'KeyF',
      altKey: true,
      shiftKey: true,
      metaKey: false,
      ctrlKey: false,
    } as KeyboardEvent;
    expect(bindingFromEvent(altShiftF)).toBe(overrides['editor.action.formatDocument'] ?? null);
    const altLeft = {
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      altKey: true,
      shiftKey: false,
      metaKey: false,
      ctrlKey: false,
    } as KeyboardEvent;
    expect(bindingFromEvent(altLeft)).toBe(overrides['workbench.action.navigateBack'] ?? null);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(YAML_PATH);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'db.run-sql',
        label: 'Run SQL',
        category: 'Database',
        defaultBinding: 'mod+enter',
        handler: () => ran.push('sql'),
      }),
      registerCommand({
        id: 'editor.action.insertLineAfter',
        label: 'Insert line below',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('insert-line'),
      }),
      registerCommand({
        id: 'browser.find',
        label: 'Find in page',
        category: 'Browser',
        defaultBinding: 'mod+f',
        handler: () => ran.push('browser-find'),
      }),
      registerCommand({
        id: 'actions.find',
        label: 'Find',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-find'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+enter', true)).toBe(true);
      expect(handleBinding('mod+f', true)).toBe(true);
      expect(ran).toEqual(['insert-line', 'editor-find']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+enter')).toBe(true);
      expect(handleBinding('mod+f')).toBe(true);
      expect(ran).toEqual(['insert-line', 'editor-find', 'sql', 'browser-find']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });

  test('user layer rebinds and unbinds profile keys', () => {
    const settings = keymap(YAML_PATH);
    try {
      setBindingOverrides({
        ...(settings['keybindings.overrides'] ?? {}),
        'editor.fold': 'mod+alt+f',
        'editor.unfold': '',
      });
      expect(bindingFor('editor.fold')).toBe('mod+alt+f');
      expect(bindingFor('editor.unfold')).toBe('');
      expect(bindingFor('editor.action.blockComment')).toBe('alt+shift+a');
    } finally {
      setBindingOverrides({});
    }
  });
});
