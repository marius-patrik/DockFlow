import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { EDITOR_ACTION_COMMANDS } from '@/lib/editor-actions';
import { clearContextKeys, setContextKey } from '@/lib/keybinding-when/context-keys';
import {
  bindingFromEvent,
  handleBinding,
  registerCommand,
  setBindingOverrides,
  setWhenClauseOverrides,
} from '@/lib/keybindings';
import { normalizeVscodeKey } from '@/lib/keybindings-json/normalize-vscode-key';

const VSCODE_YAML = '.data/resourcepacks/vscode/profiles/keybindings.yaml';
const VSCODE_JSON = '.data/resourcepacks/vscode/profiles/vscode-keybindings.json';

type KeymapDoc = { settings: Record<string, Record<string, string>> };

function keymap(path: string): KeymapDoc['settings'] {
  const doc = path.endsWith('.yaml')
    ? (parseYaml(readFileSync(path, 'utf8')) as KeymapDoc)
    : (JSON.parse(readFileSync(path, 'utf8')) as KeymapDoc);
  return doc.settings;
}

/** VS Code defaults for the next34 column/in-place/word-highlight/clipboard tail. */
const EXPECTED = {
  cursorColumnSelectUp: 'mod+alt+shift+arrowup',
  cursorColumnSelectDown: 'mod+alt+shift+arrowdown',
  cursorColumnSelectLeft: 'mod+alt+shift+arrowleft',
  cursorColumnSelectRight: 'mod+alt+shift+arrowright',
  'editor.action.inPlaceReplace.up': 'mod+shift+,',
  'editor.action.inPlaceReplace.down': 'mod+shift+.',
  'editor.action.wordHighlight.next': 'f7',
  'editor.action.wordHighlight.prev': 'shift+f7',
  'editor.action.clipboardCopyAction': 'mod+c',
  'editor.action.clipboardCutAction': 'mod+x',
  'editor.action.clipboardPasteAction': 'mod+v',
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

describe('vscode next34 editor keys (§16/§30)', () => {
  test('yaml and json keymaps bind the editor defaults identically', () => {
    const yaml = keymap(VSCODE_YAML);
    const json = keymap(VSCODE_JSON);
    for (const [id, binding] of Object.entries(EXPECTED)) {
      expect(yaml['keybindings.overrides']?.[id]).toBe(binding);
      expect(json['keybindings.overrides']?.[id]).toBe(binding);
      // Every shared key keeps its shell meaning off-editor.
      // wordHighlight additionally yields f7 to diffReview (next28)
      // inside a diff editor, VS Code parity.
      const clause = id.startsWith('editor.action.wordHighlight.')
        ? 'editorTextFocus && !isInDiffEditor'
        : 'editorTextFocus';
      expect(yaml['keybindings.whenClauses']?.[id]).toBe(clause);
      expect(json['keybindings.whenClauses']?.[id]).toBe(clause);
    }
  });

  test('every bound id is a registered editor command', () => {
    const editor = new Set(EDITOR_ACTION_COMMANDS.map(([id]) => id));
    for (const id of Object.keys(EXPECTED)) {
      expect(editor.has(id)).toBe(true);
    }
  });

  test('next34 bindings claim no key twice in the vscode keymap', () => {
    const overrides = keymap(VSCODE_YAML)['keybindings.overrides'] ?? {};
    const claims = new Map<string, string[]>();
    for (const [id, binding] of Object.entries(overrides)) {
      if (!binding) continue;
      claims.set(binding, [...(claims.get(binding) ?? []), id]);
    }
    for (const binding of Object.values(EXPECTED)) {
      // f7/shift+f7 are shared with diffReview (next28) under
      // disjoint isInDiffEditor scopes; every other key is unique.
      const expected =
        binding === 'f7'
          ? ['editor.action.wordHighlight.next', 'editor.action.diffReview.next']
          : binding === 'shift+f7'
            ? ['editor.action.wordHighlight.prev', 'editor.action.diffReview.prev']
            : undefined;
      if (expected) expect(claims.get(binding)).toEqual(expected);
      else expect(claims.get(binding)).toHaveLength(1);
    }
  });

  test('next34 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const columnUp = keyEvent({
      key: 'ArrowUp',
      code: 'ArrowUp',
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
    });
    expect(bindingFromEvent(columnUp)).toBe(EXPECTED.cursorColumnSelectUp);
    const inPlaceUp = keyEvent({ key: '<', code: 'Comma', ctrlKey: true, shiftKey: true });
    expect(bindingFromEvent(inPlaceUp)).toBe(EXPECTED['editor.action.inPlaceReplace.up']);
    const inPlaceDown = keyEvent({ key: '>', code: 'Period', ctrlKey: true, shiftKey: true });
    expect(bindingFromEvent(inPlaceDown)).toBe(EXPECTED['editor.action.inPlaceReplace.down']);
    const nextHighlight = keyEvent({ key: 'F7', code: 'F7' });
    expect(bindingFromEvent(nextHighlight)).toBe(EXPECTED['editor.action.wordHighlight.next']);
    const copy = keyEvent({ key: 'c', code: 'KeyC', ctrlKey: true });
    expect(bindingFromEvent(copy)).toBe(EXPECTED['editor.action.clipboardCopyAction']);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'document.copy',
        label: 'Copy',
        category: 'Document',
        defaultBinding: 'mod+c',
        handler: () => ran.push('doc-copy'),
      }),
      registerCommand({
        id: 'editor.action.clipboardCopyAction',
        label: 'Copy',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-copy'),
      }),
      registerCommand({
        id: 'video.next-chapter',
        label: 'Next chapter',
        category: 'Video',
        defaultBinding: 'f7',
        handler: () => ran.push('video-next'),
      }),
      registerCommand({
        id: 'editor.action.wordHighlight.next',
        label: 'Go to next symbol highlight',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-next-highlight'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      setContextKey('isInDiffEditor', false);
      expect(handleBinding('mod+c', true)).toBe(true);
      expect(handleBinding('f7')).toBe(true);
      expect(ran).toEqual(['editor-copy', 'editor-next-highlight']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+c')).toBe(true);
      expect(handleBinding('f7')).toBe(true);
      expect(ran).toEqual(['editor-copy', 'editor-next-highlight', 'doc-copy', 'video-next']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
