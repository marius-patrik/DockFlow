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
 * VS Code defaults for the next38 macOS Ctrl editor tail, verified
 * against bundled monaco-editor 0.58 (coreCommands.js:
 * cursorLineEndSelect primary 0, mac Ctrl+Shift+E; lineBreakInsert
 * primary 0, mac Ctrl+O; linesOperations.js: editor.action.joinLines
 * primary 0, mac Ctrl+J; transpose.js:
 * editor.action.transposeLetters primary 0, mac Ctrl+T — `mod` here,
 * as with cursorLineStartSelect in next37). Every key is shared with
 * an ungated workbench command (explorer mod+shift+e, open file
 * mod+o, toggle panel mod+j, show all symbols mod+t), so each editor
 * binding carries editorTextFocus: scoped wins in the editor, the
 * workbench command keeps the key off-editor.
 *
 * Omitted, shared-key: cursorLineEnd (mac Ctrl+E is
 * actions.findWithSelection's mod+e under the same when-clause),
 * deleteAllLeft (mac Cmd+Backspace is deleteWordLeft's mod+backspace),
 * deleteAllRight (mac Ctrl+K is the chord prefix; its Cmd+Delete
 * secondary is deleteWordRight's mod+delete),
 * acceptRenameInputWithPreview and openReferenceToSide (mod+enter is
 * insertLineAfter's), editor.action.inlineSuggest.acceptNextWord
 * (mod+arrowright is cursorWordEndRight's), focusSuggestion and
 * toggleSuggestionDetails (mod+space / mod+i are triggerSuggest's),
 * suggestWidgetCopy (mod+c and its mod+insert secondary are
 * clipboardCopyAction's), the Escape/Enter/Tab/arrow/page families
 * (cancelSelection, acceptSelectedSuggestion, tab/outdent, cursor
 * and suggest/sticky/rename/parameter-hint navigation already claim
 * them under editorTextFocus), editor.gotoNextSymbolFromResult (f12
 * is revealDefinition's), toggleExplainMode (mod+/ is
 * commentLine's). Omitted, unbound in Monaco/VS Code:
 * editor.action.fontZoomIn/Out/Reset, transform*, sortLines*,
 * duplicateSelection, addCursorsToTop/Bottom, focusNext/PreviousCursor,
 * add/moveSelectionToPreviousFindMatch, selectToBracket,
 * goToSelectionAnchor, peek/revealDeclaration,
 * peek/goToTypeDefinition, openLink, toggle/focusStickyScroll.
 */
const EXPECTED = {
  cursorLineEndSelect: 'mod+shift+e',
  lineBreakInsert: 'mod+o',
  'editor.action.joinLines': 'mod+j',
  'editor.action.transposeLetters': 'mod+t',
} as const;

/** Ungated workbench command sharing each next38 key off-editor. */
const SHARED_WITH = {
  'mod+shift+e': 'workbench.view.explorer',
  'mod+o': 'workbench.action.files.openFile',
  'mod+j': 'workbench.action.togglePanel',
  'mod+t': 'workbench.action.showAllSymbols',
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

describe('vscode next38 editor keys (§16/§30)', () => {
  test('yaml and json keymaps bind the editor defaults identically', () => {
    const yaml = keymap(VSCODE_YAML);
    const json = keymap(VSCODE_JSON);
    for (const [id, binding] of Object.entries(EXPECTED)) {
      expect(yaml['keybindings.overrides']?.[id]).toBe(binding);
      expect(json['keybindings.overrides']?.[id]).toBe(binding);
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

  test('each next38 key is claimed exactly twice: gated editor + ungated workbench', () => {
    const settings = keymap(VSCODE_YAML);
    const overrides = settings['keybindings.overrides'] ?? {};
    const whenClauses = settings['keybindings.whenClauses'] ?? {};
    for (const [binding, workbenchId] of Object.entries(SHARED_WITH)) {
      const claimants = Object.entries(overrides)
        .filter(([, value]) => value === binding)
        .map(([id]) => id)
        .sort();
      expect(claimants).toHaveLength(2);
      expect(claimants).toContain(workbenchId);
      expect(whenClauses[workbenchId] ?? '').toBe('');
      const editorId = claimants.find((id) => id !== workbenchId) ?? '';
      expect(whenClauses[editorId]).toBe('editorTextFocus');
    }
  });

  test('next38 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    expect(
      bindingFromEvent(keyEvent({ key: 'E', code: 'KeyE', ctrlKey: true, shiftKey: true })),
    ).toBe(EXPECTED.cursorLineEndSelect);
    expect(bindingFromEvent(keyEvent({ key: 'o', code: 'KeyO', ctrlKey: true }))).toBe(
      EXPECTED.lineBreakInsert,
    );
    expect(bindingFromEvent(keyEvent({ key: 'j', code: 'KeyJ', ctrlKey: true }))).toBe(
      EXPECTED['editor.action.joinLines'],
    );
    expect(bindingFromEvent(keyEvent({ key: 't', code: 'KeyT', ctrlKey: true }))).toBe(
      EXPECTED['editor.action.transposeLetters'],
    );
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'workbench.action.togglePanel',
        label: 'Toggle panel',
        category: 'View',
        defaultBinding: '',
        handler: () => ran.push('panel'),
      }),
      registerCommand({
        id: 'editor.action.joinLines',
        label: 'Join lines',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('join-lines'),
      }),
      registerCommand({
        id: 'workbench.view.explorer',
        label: 'Explorer',
        category: 'View',
        defaultBinding: '',
        handler: () => ran.push('explorer'),
      }),
      registerCommand({
        id: 'cursorLineEndSelect',
        label: 'Select to line end',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('line-end-select'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+j')).toBe(true);
      expect(handleBinding('mod+shift+e')).toBe(true);
      expect(ran).toEqual(['join-lines', 'line-end-select']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+j')).toBe(true);
      expect(handleBinding('mod+shift+e')).toBe(true);
      expect(ran).toEqual(['join-lines', 'line-end-select', 'panel', 'explorer']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
