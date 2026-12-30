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
import { VSCODE_COMMAND_ALIASES } from '@/lib/vscode-command-aliases';

const VSCODE_YAML = '.data/resourcepacks/vscode/profiles/keybindings.yaml';
const VSCODE_JSON = '.data/resourcepacks/vscode/profiles/vscode-keybindings.json';

type KeymapDoc = { settings: Record<string, Record<string, string>> };

function keymap(path: string): KeymapDoc['settings'] {
  const doc = path.endsWith('.yaml')
    ? (parseYaml(readFileSync(path, 'utf8')) as KeymapDoc)
    : (JSON.parse(readFileSync(path, 'utf8')) as KeymapDoc);
  return doc.settings;
}

/** VS Code defaults for the next28 editor/workbench long tail. */
const EXPECTED: Record<string, string> = {
  'editor.action.organizeImports': 'alt+shift+o',
  'editor.action.peekImplementation': 'mod+shift+f12',
  'editor.action.inPlaceReplace.up': 'mod+shift+,',
  'editor.action.inPlaceReplace.down': 'mod+shift+.',
  cursorColumnSelectLeft: 'mod+alt+shift+arrowleft',
  cursorColumnSelectRight: 'mod+alt+shift+arrowright',
  cursorColumnSelectUp: 'mod+alt+shift+arrowup',
  cursorColumnSelectDown: 'mod+alt+shift+arrowdown',
  'editor.action.diffReview.next': 'f7',
  'editor.action.diffReview.prev': 'shift+f7',
  'editor.action.accessibleView': 'alt+f2',
  'workbench.action.pinEditor': 'mod+k shift+enter',
};

/** Diff/accessible keys only claim their key inside the editor. */
const WHEN_CLAUSES: Record<string, string> = {
  // VS Code parity: diffReview owns f7 only inside a diff editor;
  // wordHighlight (next34) owns it in a plain editor.
  'editor.action.diffReview.next': 'editorTextFocus && isInDiffEditor',
  'editor.action.diffReview.prev': 'editorTextFocus && isInDiffEditor',
  'editor.action.accessibleView': 'editorTextFocus',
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

describe('vscode next28 editor keys (§16/§30)', () => {
  test('yaml and json keymaps bind the defaults identically', () => {
    const yaml = keymap(VSCODE_YAML);
    const json = keymap(VSCODE_JSON);
    for (const [id, binding] of Object.entries(EXPECTED)) {
      expect(yaml['keybindings.overrides']?.[id]).toBe(binding);
      expect(json['keybindings.overrides']?.[id]).toBe(binding);
    }
    for (const [id, clause] of Object.entries(WHEN_CLAUSES)) {
      expect(yaml['keybindings.whenClauses']?.[id]).toBe(clause);
      expect(json['keybindings.whenClauses']?.[id]).toBe(clause);
    }
  });

  test('every bound id resolves to a registered command or alias', () => {
    const editor = new Set(EDITOR_ACTION_COMMANDS.map(([id]) => id));
    for (const id of Object.keys(EXPECTED)) {
      if (id === 'workbench.action.pinEditor') continue;
      expect(editor.has(id)).toBe(true);
    }
    const pin = VSCODE_COMMAND_ALIASES.find((alias) => alias.id === 'workbench.action.pinEditor');
    expect(pin?.targetId).toBe('window.toggle-pin-tab');
  });

  test('bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const altShiftO = keyEvent({ key: 'O', code: 'KeyO', altKey: true, shiftKey: true });
    expect(bindingFromEvent(altShiftO)).toBe(EXPECTED['editor.action.organizeImports']);
    const columnLeft = keyEvent({
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
    });
    expect(bindingFromEvent(columnLeft)).toBe(EXPECTED.cursorColumnSelectLeft);
  });

  test('shifted punctuation matches its base-key binding spelling', () => {
    // Browsers report the shifted character; bindings name base+shift.
    const cases: Array<[Partial<KeyboardEvent>, string]> = [
      [{ key: '<', code: 'Comma', ctrlKey: true, shiftKey: true }, 'mod+shift+,'],
      [{ key: '>', code: 'Period', ctrlKey: true, shiftKey: true }, 'mod+shift+.'],
      [{ key: '{', code: 'BracketLeft', ctrlKey: true, shiftKey: true }, 'mod+shift+['],
      [{ key: '}', code: 'BracketRight', ctrlKey: true, shiftKey: true }, 'mod+shift+]'],
      [{ key: '~', code: 'Backquote', ctrlKey: true, shiftKey: true }, 'mod+shift+`'],
      [{ key: '|', code: 'Backslash', ctrlKey: true, shiftKey: true }, 'mod+shift+\\'],
      [{ key: '?', code: 'Slash', shiftKey: true }, 'shift+/'],
    ];
    for (const [init, binding] of cases) {
      expect(bindingFromEvent(keyEvent(init))).toBe(binding);
    }
    // Unshifted punctuation keeps reporting the typed character.
    expect(bindingFromEvent(keyEvent({ key: ',', code: 'Comma', ctrlKey: true }))).toBe('mod+,');
  });

  test('when-clauses keep f7 on its own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'test.shell-f7',
        label: 'Shell F7',
        category: 'Test',
        defaultBinding: 'f7',
        handler: () => ran.push('shell'),
      }),
      registerCommand({
        id: 'editor.action.diffReview.next',
        label: 'Next change',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('diff-next'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      setContextKey('isInDiffEditor', true);
      expect(handleBinding('f7')).toBe(true);
      setContextKey('editorTextFocus', false);
      setContextKey('isInDiffEditor', false);
      expect(handleBinding('f7')).toBe(true);
      expect(ran).toEqual(['diff-next', 'shell']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
