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

/** VS Code defaults for the next32 anchor/context/cursor long tail. */
const EXPECTED = {
  'editor.action.setSelectionAnchor': 'mod+k mod+b',
  'editor.action.selectFromAnchorToCursor': 'mod+k mod+k',
  'editor.action.showContextMenu': 'shift+f10',
  'editor.action.removeBrackets': 'mod+alt+backspace',
  'editor.toggleFoldRecursively': 'mod+k mod+shift+l',
  'editor.action.linkedEditing': 'mod+shift+f2',
  cursorLeft: 'arrowleft',
  cursorRight: 'arrowright',
  cursorUp: 'arrowup',
  cursorDown: 'arrowdown',
  deleteLeft: 'backspace',
  deleteRight: 'delete',
} as const;

function keyEvent(init: Partial<KeyboardEvent>): KeyboardEvent {
  return {
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ctrlKey: false,
    ...init,
  } as KeyboardEvent;
}

describe('vscode next32 editor keys (§16/§30)', () => {
  test('yaml and json keymaps bind the editor defaults identically', () => {
    const yaml = keymap(VSCODE_YAML);
    const json = keymap(VSCODE_JSON);
    for (const [id, binding] of Object.entries(EXPECTED)) {
      expect(yaml['keybindings.overrides']?.[id]).toBe(binding);
      expect(json['keybindings.overrides']?.[id]).toBe(binding);
      // Every shared key keeps its shell meaning off-editor.
      expect(yaml['keybindings.whenClauses']?.[id]).toBe('editorTextFocus');
      expect(json['keybindings.whenClauses']?.[id]).toBe('editorTextFocus');
    }
  });

  test('every bound id is a registered editor command', () => {
    const editor = new Set(EDITOR_ACTION_COMMANDS.map(([id]) => id));
    for (const id of Object.keys(EXPECTED)) {
      expect(editor.has(id)).toBe(true);
    }
  });

  test('next32 bindings claim no key twice in the vscode keymap', () => {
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

  test('next32 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const left = keyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(bindingFromEvent(left)).toBe(EXPECTED.cursorLeft);
    const backspace = keyEvent({ key: 'Backspace', code: 'Backspace' });
    expect(bindingFromEvent(backspace)).toBe(EXPECTED.deleteLeft);
    const removeBrackets = keyEvent({
      key: 'Backspace',
      code: 'Backspace',
      ctrlKey: true,
      altKey: true,
    });
    expect(bindingFromEvent(removeBrackets)).toBe(EXPECTED['editor.action.removeBrackets']);
    const contextMenu = keyEvent({ key: 'F10', code: 'F10', shiftKey: true });
    expect(bindingFromEvent(contextMenu)).toBe(EXPECTED['editor.action.showContextMenu']);
    const linkedEditing = keyEvent({ key: 'F2', code: 'F2', ctrlKey: true, shiftKey: true });
    expect(bindingFromEvent(linkedEditing)).toBe(EXPECTED['editor.action.linkedEditing']);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'video.seek-back',
        label: 'Seek back',
        category: 'Video',
        defaultBinding: 'arrowleft',
        handler: () => ran.push('video-seek'),
      }),
      registerCommand({
        id: 'cursorLeft',
        label: 'Move cursor left',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('cursor-left'),
      }),
      registerCommand({
        id: 'document.remove-brackets',
        label: 'Remove brackets',
        category: 'Document',
        defaultBinding: 'mod+alt+backspace',
        handler: () => ran.push('doc-remove-brackets'),
      }),
      registerCommand({
        id: 'editor.action.removeBrackets',
        label: 'Remove brackets',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-remove-brackets'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      // Plain arrows are Monaco-native while typing; the shell route is
      // exercised off-typing, where the when-clause still scopes it.
      // Mod+alt+backspace fires while typing and routes to the editor.
      expect(handleBinding('arrowleft')).toBe(true);
      expect(handleBinding('mod+alt+backspace', true)).toBe(true);
      expect(ran).toEqual(['cursor-left', 'editor-remove-brackets']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('arrowleft')).toBe(true);
      expect(handleBinding('mod+alt+backspace')).toBe(true);
      expect(ran).toEqual([
        'cursor-left',
        'editor-remove-brackets',
        'video-seek',
        'doc-remove-brackets',
      ]);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
