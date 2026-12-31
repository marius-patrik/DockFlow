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
 * VS Code defaults for the next37 tab / selection-cancel / suggest-accept
 * tail, verified against bundled monaco-editor 0.58 (coreCommands.js:
 * tab Tab and outdent Shift+Tab under editorTextFocus &&
 * tabDoesNotMoveFocus, cancelSelection Escape with Shift+Escape
 * secondary, removeSecondaryCursors Escape / Shift+Escape at higher
 * weight, cursorLineStartSelect Ctrl+Shift+A on macOS — `mod` here;
 * suggestController.js: acceptSelectedSuggestion Enter when the suggest
 * widget accepts on enter, acceptAlternativeSelectedSuggestion
 * Shift+Enter; standaloneCommandsQuickAccess.js:
 * editor.action.quickCommand F1). The keymap carries one binding per
 * command, so cancelSelection takes Escape and removeSecondaryCursors
 * its Shift+Escape secondary; Monaco resolves both keys by precondition
 * inside the editor. cursorLineStart is left out: its macOS Ctrl+A is
 * already editor.action.selectAll. toggleSuggestionDetails is left out:
 * its Ctrl+I secondary is triggerSuggest's key while no suggestion is
 * focused.
 */
const EXPECTED = {
  tab: 'tab',
  outdent: 'shift+tab',
  cancelSelection: 'escape',
  removeSecondaryCursors: 'shift+escape',
  acceptSelectedSuggestion: 'enter',
  acceptAlternativeSelectedSuggestion: 'shift+enter',
  cursorLineStartSelect: 'mod+shift+a',
  'editor.action.quickCommand': 'f1',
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

describe('vscode next37 editor keys (§16/§30)', () => {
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

  test('next37 bindings claim no key twice in the vscode keymap', () => {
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

  test('next37 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    expect(bindingFromEvent(keyEvent({ key: 'Tab', code: 'Tab' }))).toBe(EXPECTED.tab);
    expect(bindingFromEvent(keyEvent({ key: 'Tab', code: 'Tab', shiftKey: true }))).toBe(
      EXPECTED.outdent,
    );
    expect(bindingFromEvent(keyEvent({ key: 'Escape', code: 'Escape' }))).toBe(
      EXPECTED.cancelSelection,
    );
    expect(bindingFromEvent(keyEvent({ key: 'Escape', code: 'Escape', shiftKey: true }))).toBe(
      EXPECTED.removeSecondaryCursors,
    );
    expect(bindingFromEvent(keyEvent({ key: 'Enter', code: 'Enter' }))).toBe(
      EXPECTED.acceptSelectedSuggestion,
    );
    expect(bindingFromEvent(keyEvent({ key: 'Enter', code: 'Enter', shiftKey: true }))).toBe(
      EXPECTED.acceptAlternativeSelectedSuggestion,
    );
    expect(
      bindingFromEvent(keyEvent({ key: 'A', code: 'KeyA', ctrlKey: true, shiftKey: true })),
    ).toBe(EXPECTED.cursorLineStartSelect);
    expect(bindingFromEvent(keyEvent({ key: 'F1', code: 'F1' }))).toBe(
      EXPECTED['editor.action.quickCommand'],
    );
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'shell.line-start-select',
        label: 'Shell line start select',
        category: 'Shell',
        defaultBinding: 'mod+shift+a',
        handler: () => ran.push('shell-line-start-select'),
      }),
      registerCommand({
        id: 'cursorLineStartSelect',
        label: 'Select to line start',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-line-start-select'),
      }),
      registerCommand({
        id: 'tab',
        label: 'Tab',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-tab'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+shift+a')).toBe(true);
      expect(handleBinding('tab')).toBe(true);
      expect(ran).toEqual(['editor-line-start-select', 'editor-tab']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+shift+a')).toBe(true);
      expect(ran).toEqual(['editor-line-start-select', 'editor-tab', 'shell-line-start-select']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
