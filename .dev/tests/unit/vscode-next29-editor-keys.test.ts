import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { EDITOR_ACTION_COMMANDS } from '@dockflow/plugin-code/functions/editor-actions';
import { parse as parseYaml } from 'yaml';
import { clearContextKeys } from '@/lib/keybinding-when/clear-context-keys';
import { setContextKey } from '@/lib/keybinding-when/set-context-key';
import {
  bindingFromEvent,
  handleBinding,
  setBindingOverrides,
  setWhenClauseOverrides,
} from '@/lib/keybindings';
import { normalizeVscodeKey } from '@/lib/keybindings-json/normalize-vscode-key';
import { registerCommand } from '@/lib/register-command';

const VSCODE_YAML = '.data/resourcepacks/vscode/profiles/keybindings.yaml';
const VSCODE_JSON = '.data/resourcepacks/vscode/profiles/vscode-keybindings.json';

type KeymapDoc = { settings: Record<string, Record<string, string>> };

function keymap(path: string): KeymapDoc['settings'] {
  const doc = path.endsWith('.yaml')
    ? (parseYaml(readFileSync(path, 'utf8')) as KeymapDoc)
    : (JSON.parse(readFileSync(path, 'utf8')) as KeymapDoc);
  return doc.settings;
}

/** VS Code defaults for the next29 editor long tail. */
const EXPECTED: Record<string, string> = {
  'editor.action.nextMatchFindAction': 'f3',
  'editor.action.previousMatchFindAction': 'shift+f3',
  'editor.action.nextSelectionMatchFindAction': 'mod+f3',
  'editor.action.previousSelectionMatchFindAction': 'mod+shift+f3',
  'editor.action.refactor': 'mod+shift+r',
  'editor.action.toggleTabFocusMode': 'mod+m',
  'editor.action.inlineSuggest.trigger': 'alt+\\',
  'editor.foldAllBlockComments': 'mod+k mod+/',
  'editor.foldAllMarkerRegions': 'mod+k mod+8',
  'editor.unfoldAllMarkerRegions': 'mod+k mod+9',
  scrollLineUp: 'mod+arrowup',
  scrollLineDown: 'mod+arrowdown',
  scrollPageUp: 'alt+pageup',
  scrollPageDown: 'alt+pagedown',
};

/** Shared keys keep their shell meaning off-editor. */
const WHEN_CLAUSES: Record<string, string> = {
  'editor.action.nextMatchFindAction': 'editorTextFocus',
  'editor.action.previousMatchFindAction': 'editorTextFocus',
  'editor.action.refactor': 'editorTextFocus',
  'editor.action.toggleTabFocusMode': 'editorTextFocus',
  scrollLineUp: 'editorTextFocus',
  scrollLineDown: 'editorTextFocus',
  scrollPageUp: 'editorTextFocus',
  scrollPageDown: 'editorTextFocus',
};

function keyEvent(init: Partial<KeyboardEvent>): KeyboardEvent {
  return {
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ctrlKey: false,
    ...init,
  } as KeyboardEvent;
}

describe('vscode next29 editor keys (§16/§30)', () => {
  test('yaml and json keymaps bind the editor defaults identically', () => {
    const yaml = keymap(VSCODE_YAML);
    const json = keymap(VSCODE_JSON);
    for (const [id, binding] of Object.entries(EXPECTED)) {
      expect(yaml['keybindings.overrides']?.[id]).toBe(binding);
      expect(json['keybindings.overrides']?.[id]).toBe(binding);
    }
    expect(yaml['keybindings.whenClauses']).toEqual(expect.objectContaining(WHEN_CLAUSES));
    expect(json['keybindings.whenClauses']).toEqual(expect.objectContaining(WHEN_CLAUSES));
  });

  test('every bound id is a registered editor command', () => {
    const editor = new Set(EDITOR_ACTION_COMMANDS.map(([id]) => id));
    for (const id of Object.keys(EXPECTED)) {
      expect(editor.has(id)).toBe(true);
    }
  });

  test('next29 bindings claim no key twice in the vscode keymap', () => {
    const overrides = keymap(VSCODE_YAML)['keybindings.overrides'] ?? {};
    const claims = new Map<string, string[]>();
    for (const [id, binding] of Object.entries(overrides)) {
      if (!binding) continue;
      claims.set(binding, [...(claims.get(binding) ?? []), id]);
    }
    for (const binding of Object.values(EXPECTED)) {
      expect(claims.get(binding)).toHaveLength(1);
    }
  });

  test('next29 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const f3 = keyEvent({ key: 'F3', code: 'F3' });
    expect(bindingFromEvent(f3)).toBe(EXPECTED['editor.action.nextMatchFindAction']);
    const ctrlShiftF3 = keyEvent({ key: 'F3', code: 'F3', ctrlKey: true, shiftKey: true });
    expect(bindingFromEvent(ctrlShiftF3)).toBe(
      EXPECTED['editor.action.previousSelectionMatchFindAction'],
    );
    const altBackslash = keyEvent({ key: '\\', code: 'Backslash', altKey: true });
    expect(bindingFromEvent(altBackslash)).toBe(EXPECTED['editor.action.inlineSuggest.trigger']);
    const ctrlUp = keyEvent({ key: 'ArrowUp', code: 'ArrowUp', ctrlKey: true });
    expect(bindingFromEvent(ctrlUp)).toBe(EXPECTED.scrollLineUp);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'image.adjustments',
        label: 'Adjustments',
        category: 'Image',
        defaultBinding: 'mod+m',
        handler: () => ran.push('image-adjustments'),
      }),
      registerCommand({
        id: 'editor.action.toggleTabFocusMode',
        label: 'Toggle tab key moves focus',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('tab-focus'),
      }),
      registerCommand({
        id: 'pdf.rotate',
        label: 'Rotate PDF',
        category: 'PDF',
        defaultBinding: 'mod+shift+r',
        handler: () => ran.push('pdf-rotate'),
      }),
      registerCommand({
        id: 'editor.action.refactor',
        label: 'Refactor',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('refactor'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+m', true)).toBe(true);
      expect(handleBinding('mod+shift+r', true)).toBe(true);
      expect(ran).toEqual(['tab-focus', 'refactor']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+m')).toBe(true);
      expect(handleBinding('mod+shift+r')).toBe(true);
      expect(ran).toEqual(['tab-focus', 'refactor', 'image-adjustments', 'pdf-rotate']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
