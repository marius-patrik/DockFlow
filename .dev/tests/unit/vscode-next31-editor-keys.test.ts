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

/** VS Code defaults for the next31 cursor-selection long tail. */
const EXPECTED: Record<string, string> = {
  'editor.action.selectAll': 'mod+a',
  cursorLeftSelect: 'shift+arrowleft',
  cursorRightSelect: 'shift+arrowright',
  cursorUpSelect: 'shift+arrowup',
  cursorDownSelect: 'shift+arrowdown',
  cursorHomeSelect: 'shift+home',
  cursorEndSelect: 'shift+end',
  cursorTopSelect: 'mod+shift+home',
  cursorBottomSelect: 'mod+shift+end',
  cursorPageUpSelect: 'shift+pageup',
  cursorPageDownSelect: 'shift+pagedown',
  cursorWordLeftSelect: 'mod+shift+arrowleft',
  cursorWordEndRightSelect: 'mod+shift+arrowright',
};

/** Every shared selection key keeps its shell meaning off-editor. */
const WHEN_CLAUSES: Record<string, string> = Object.fromEntries(
  Object.keys(EXPECTED).map((id) => [id, 'editorTextFocus']),
);

function keyEvent(init: Partial<KeyboardEvent>): KeyboardEvent {
  return {
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ctrlKey: false,
    ...init,
  } as KeyboardEvent;
}

describe('vscode next31 editor keys (§16/§30)', () => {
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

  test('next31 bindings claim no key twice in the vscode keymap', () => {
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

  test('next31 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const shiftLeft = keyEvent({ key: 'ArrowLeft', code: 'ArrowLeft', shiftKey: true });
    expect(bindingFromEvent(shiftLeft)).toBe(EXPECTED.cursorLeftSelect);
    const ctrlShiftLeft = keyEvent({
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      ctrlKey: true,
      shiftKey: true,
    });
    expect(bindingFromEvent(ctrlShiftLeft)).toBe(EXPECTED.cursorWordLeftSelect);
    const ctrlA = keyEvent({ key: 'a', code: 'KeyA', ctrlKey: true });
    expect(bindingFromEvent(ctrlA)).toBe(EXPECTED['editor.action.selectAll']);
    const shiftPageDown = keyEvent({ key: 'PageDown', code: 'PageDown', shiftKey: true });
    expect(bindingFromEvent(shiftPageDown)).toBe(EXPECTED.cursorPageDownSelect);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'video.seek-back-long',
        label: 'Seek back long',
        category: 'Video',
        defaultBinding: 'shift+arrowleft',
        handler: () => ran.push('video-seek'),
      }),
      registerCommand({
        id: 'cursorLeftSelect',
        label: 'Select left',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('select-left'),
      }),
      registerCommand({
        id: 'document.select-all',
        label: 'Select all objects',
        category: 'Document',
        defaultBinding: 'mod+a',
        handler: () => ran.push('doc-select-all'),
      }),
      registerCommand({
        id: 'editor.action.selectAll',
        label: 'Select all',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-select-all'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      // Plain shift+arrows are Monaco-native while typing; the shell
      // route is exercised off-typing, where the when-clause still
      // scopes it. Mod+a fires while typing and routes to the editor.
      expect(handleBinding('shift+arrowleft')).toBe(true);
      expect(handleBinding('mod+a', true)).toBe(true);
      expect(ran).toEqual(['select-left', 'editor-select-all']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('shift+arrowleft')).toBe(true);
      expect(handleBinding('mod+a')).toBe(true);
      expect(ran).toEqual(['select-left', 'editor-select-all', 'video-seek', 'doc-select-all']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
