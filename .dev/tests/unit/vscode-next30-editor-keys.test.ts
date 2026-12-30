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

/** VS Code defaults for the next30 folding/cursor long tail. */
const EXPECTED: Record<string, string> = {
  'editor.foldAllExcept': 'mod+k mod+-',
  'editor.unfoldAllExcept': 'mod+k mod+=',
  'editor.createFoldingRangeFromSelection': 'mod+k mod+,',
  'editor.removeManualFoldingRanges': 'mod+k mod+.',
  cursorHome: 'home',
  cursorEnd: 'end',
  cursorTop: 'mod+home',
  cursorBottom: 'mod+end',
  cursorPageUp: 'pageup',
  cursorPageDown: 'pagedown',
  cursorWordLeft: 'mod+arrowleft',
  cursorWordEndRight: 'mod+arrowright',
  deleteWordLeft: 'mod+backspace',
  deleteWordRight: 'mod+delete',
};

/** Shared cursor keys keep their shell meaning off-editor. */
const WHEN_CLAUSES: Record<string, string> = Object.fromEntries(
  Object.keys(EXPECTED)
    .filter((id) => !id.startsWith('editor.'))
    .map((id) => [id, 'editorTextFocus']),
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

describe('vscode next30 editor keys (§16/§30)', () => {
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

  test('next30 bindings claim no key twice in the vscode keymap', () => {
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

  test('next30 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const home = keyEvent({ key: 'Home', code: 'Home' });
    expect(bindingFromEvent(home)).toBe(EXPECTED.cursorHome);
    const ctrlLeft = keyEvent({ key: 'ArrowLeft', code: 'ArrowLeft', ctrlKey: true });
    expect(bindingFromEvent(ctrlLeft)).toBe(EXPECTED.cursorWordLeft);
    const ctrlBackspace = keyEvent({ key: 'Backspace', code: 'Backspace', ctrlKey: true });
    expect(bindingFromEvent(ctrlBackspace)).toBe(EXPECTED.deleteWordLeft);
    const pageDown = keyEvent({ key: 'PageDown', code: 'PageDown' });
    expect(bindingFromEvent(pageDown)).toBe(EXPECTED.cursorPageDown);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'video.seek-back-medium',
        label: 'Seek back',
        category: 'Video',
        defaultBinding: 'mod+arrowleft',
        handler: () => ran.push('video-seek'),
      }),
      registerCommand({
        id: 'cursorWordLeft',
        label: 'Move cursor word left',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('word-left'),
      }),
      registerCommand({
        id: 'document.line-start',
        label: 'Start of line',
        category: 'Document',
        defaultBinding: 'home',
        handler: () => ran.push('doc-home'),
      }),
      registerCommand({
        id: 'cursorHome',
        label: 'Go to beginning of line',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('cursor-home'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+arrowleft', true)).toBe(true);
      // Plain home is Monaco-native while typing; the shell route is
      // exercised off-typing, where the when-clause still scopes it.
      expect(handleBinding('home')).toBe(true);
      expect(ran).toEqual(['word-left', 'cursor-home']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+arrowleft')).toBe(true);
      expect(handleBinding('home')).toBe(true);
      expect(ran).toEqual(['word-left', 'cursor-home', 'video-seek', 'doc-home']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
