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

/** VS Code defaults for the next33 undo/column/find/reference long tail. */
const EXPECTED = {
  undo: 'mod+z',
  redo: 'mod+shift+z',
  cursorColumnSelectPageUp: 'mod+alt+shift+pageup',
  cursorColumnSelectPageDown: 'mod+alt+shift+pagedown',
  toggleFindCaseSensitive: 'alt+c',
  toggleFindWholeWord: 'alt+w',
  toggleFindRegex: 'alt+r',
  toggleFindInSelection: 'alt+l',
  togglePreserveCase: 'alt+p',
  'editor.action.replaceOne': 'mod+shift+1',
  'editor.action.replaceAll': 'mod+alt+enter',
  'editor.action.selectAllMatches': 'alt+enter',
  goToNextReference: 'f4',
  goToPreviousReference: 'shift+f4',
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

describe('vscode next33 editor keys (§16/§30)', () => {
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

  test('next33 bindings claim no key twice in the vscode keymap', () => {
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

  test('next33 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const undo = keyEvent({ key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(bindingFromEvent(undo)).toBe(EXPECTED.undo);
    const columnPageUp = keyEvent({
      key: 'PageUp',
      code: 'PageUp',
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
    });
    expect(bindingFromEvent(columnPageUp)).toBe(EXPECTED.cursorColumnSelectPageUp);
    const toggleRegex = keyEvent({ key: 'r', code: 'KeyR', altKey: true });
    expect(bindingFromEvent(toggleRegex)).toBe(EXPECTED.toggleFindRegex);
    const replaceOne = keyEvent({ key: '!', code: 'Digit1', ctrlKey: true, shiftKey: true });
    expect(bindingFromEvent(replaceOne)).toBe(EXPECTED['editor.action.replaceOne']);
    const nextReference = keyEvent({ key: 'F4', code: 'F4' });
    expect(bindingFromEvent(nextReference)).toBe(EXPECTED.goToNextReference);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'video.next-chapter',
        label: 'Next chapter',
        category: 'Video',
        defaultBinding: 'f4',
        handler: () => ran.push('video-next'),
      }),
      registerCommand({
        id: 'goToNextReference',
        label: 'Go to next reference',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-next-reference'),
      }),
      registerCommand({
        id: 'document.undo',
        label: 'Undo',
        category: 'Document',
        defaultBinding: 'mod+z',
        handler: () => ran.push('doc-undo'),
      }),
      registerCommand({
        id: 'undo',
        label: 'Undo',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-undo'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('f4')).toBe(true);
      expect(handleBinding('mod+z', true)).toBe(true);
      expect(ran).toEqual(['editor-next-reference', 'editor-undo']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('f4')).toBe(true);
      expect(handleBinding('mod+z')).toBe(true);
      expect(ran).toEqual(['editor-next-reference', 'editor-undo', 'video-next', 'doc-undo']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
