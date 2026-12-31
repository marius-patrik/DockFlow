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

/**
 * VS Code defaults for the next36 word-part / code-action / suggest /
 * find-with-selection / peek tail, verified against bundled
 * monaco-editor 0.58 (wordPartOperations.js Ctrl+Alt+arrows on macOS,
 * Ctrl+Alt+arrows in VS Code on Windows/Linux — `mod` here;
 * codeActionCommands.js organizeImports Shift+Alt+O and autoFix
 * Shift+Alt+Period; suggestController.js toggleSuggestionFocus
 * CtrlCmd+Alt+Space; findController.js actions.findWithSelection
 * CtrlCmd+E on macOS; referencesController.js togglePeekWidgetFocus
 * chord CtrlCmd+K F2). Word-part select ships unbound: its macOS
 * WinCtrl+Alt+Shift+arrows is indistinguishable from column
 * select's CtrlCmd+Alt+Shift+arrows in the mod binding format, and
 * column select wins that key. deleteWordPartLeft is left out: its
 * Ctrl+Alt+Backspace is already editor.action.removeBrackets.
 */
const EXPECTED = {
  cursorWordPartLeft: 'mod+alt+arrowleft',
  cursorWordPartRight: 'mod+alt+arrowright',
  cursorWordPartLeftSelect: '',
  cursorWordPartRightSelect: '',
  deleteWordPartRight: 'mod+alt+delete',
  'editor.action.organizeImports': 'alt+shift+o',
  'editor.action.autoFix': 'alt+shift+.',
  toggleSuggestionFocus: 'mod+alt+space',
  'actions.findWithSelection': 'mod+e',
  togglePeekWidgetFocus: 'mod+k f2',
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

describe('vscode next36 editor keys (§16/§30)', () => {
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

  test('next36 bindings claim no key twice in the vscode keymap', () => {
    const overrides = keymap(VSCODE_YAML)['keybindings.overrides'] ?? {};
    const claims = new Map<string, string[]>();
    for (const [id, binding] of Object.entries(overrides)) {
      if (!binding) continue;
      claims.set(binding, [...(claims.get(binding) ?? []), id]);
    }
    for (const binding of Object.values(EXPECTED)) {
      if (!binding) continue;
      expect(claims.get(binding)).toHaveLength(1);
    }
  });

  test('next36 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      if (!binding) continue;
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const wordPart = keyEvent({
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      ctrlKey: true,
      altKey: true,
    });
    expect(bindingFromEvent(wordPart)).toBe(EXPECTED.cursorWordPartLeft);
    const organize = keyEvent({ key: 'O', code: 'KeyO', altKey: true, shiftKey: true });
    expect(bindingFromEvent(organize)).toBe(EXPECTED['editor.action.organizeImports']);
    // Shift+. is '>' as a character, '.' as a binding; macOS
    // Option+Shift+. composes a character — the physical code wins.
    const autoFix = keyEvent({ key: '>', code: 'Period', altKey: true, shiftKey: true });
    expect(bindingFromEvent(autoFix)).toBe(EXPECTED['editor.action.autoFix']);
    const chordFirst = keyEvent({ key: 'k', code: 'KeyK', ctrlKey: true });
    expect(bindingFromEvent(chordFirst)).toBe('mod+k');
    const chordSecond = keyEvent({ key: 'F2', code: 'F2' });
    expect(bindingFromEvent(chordSecond)).toBe('f2');
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'shell.word-part-left',
        label: 'Shell word part left',
        category: 'Shell',
        defaultBinding: 'mod+alt+arrowleft',
        handler: () => ran.push('shell-word-part-left'),
      }),
      registerCommand({
        id: 'cursorWordPartLeft',
        label: 'Move cursor word part left',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-word-part-left'),
      }),
      registerCommand({
        id: 'editor.action.organizeImports',
        label: 'Organize imports',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-organize-imports'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+alt+arrowleft')).toBe(true);
      expect(handleBinding('alt+shift+o')).toBe(true);
      expect(ran).toEqual(['editor-word-part-left', 'editor-organize-imports']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+alt+arrowleft')).toBe(true);
      expect(ran).toEqual([
        'editor-word-part-left',
        'editor-organize-imports',
        'shell-word-part-left',
      ]);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
