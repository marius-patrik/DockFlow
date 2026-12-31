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
 * VS Code defaults for the next39 editor quick-access tail, verified
 * against bundled monaco-editor 0.58 (standalone/browser/quickAccess:
 * editor.action.gotoLine primary CtrlCmd+G, mac Ctrl+G;
 * editor.action.quickOutline primary CtrlCmd+Shift+O — `mod` here).
 * Both ids already sit in EDITOR_ACTION_COMMANDS, so the table count
 * is unchanged by this batch. Every key is shared with an ungated
 * workbench command (goto line mod+g, goto symbol mod+shift+o), so
 * each editor binding carries editorTextFocus: scoped wins in the
 * editor, the workbench command keeps the key off-editor.
 *
 * With this batch the bundled Monaco primary defaults are exhausted
 * against dev plus queued next26/27/29-38. Omitted, shared-key under
 * the same editorTextFocus clause: cursorLineStart (mac Ctrl+A is
 * selectAll's mod+a), cursorWordEndLeft/Select and
 * cursorWordStartRight/Select (mod+arrowleft/right and shifted are
 * cursorWordLeft/cursorWordEndRight's), deleteWordEndLeft/Right
 * (mod+backspace/mod+delete are deleteWordLeft/Right's),
 * deleteWordPartLeft (mac Ctrl+Alt+Backspace is removeBrackets'
 * mod+alt+backspace), and the Escape/Enter/Tab/arrow/page/home/end
 * widget families (suggest, hover, peek, rename, snippet, sticky
 * scroll, parameter hints, color picker, find/reference close and
 * navigation already claim them). Omitted, unbound in Monaco:
 * editor.action.gotoOffset, pasteAs/pasteAsText, sourceAction,
 * fixAll, codeAction, showOrFocusStandaloneColorPicker,
 * showDefinitionPreviewHover, hover verbosity, inlineSuggest
 * acceptNextLine/renameSymbol, and the unbound tail recorded by
 * next34-38 (fontZoom, transform, sortLines, duplicateSelection,
 * addCursorsToTop/Bottom, focusNext/PreviousCursor, cursorRedo,
 * previous-find-match selection, selectToBracket,
 * goToSelectionAnchor, declaration/type-definition peek+go-to,
 * openLink, sticky-scroll toggle/focus). Secondary defaults (e.g.
 * clipboard mod+insert/shift+insert, insertCursor mod+shift+arrow)
 * cannot ride the one-binding-per-id overrides map.
 */
const EXPECTED = {
  'editor.action.gotoLine': 'mod+g',
  'editor.action.quickOutline': 'mod+shift+o',
} as const;

/** Ungated workbench command sharing each next39 key off-editor. */
const SHARED_WITH = {
  'mod+g': 'workbench.action.gotoLine',
  'mod+shift+o': 'workbench.action.gotoSymbol',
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

describe('vscode next39 editor keys (§16/§30)', () => {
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

  test('each next39 key is claimed exactly twice: gated editor + ungated workbench', () => {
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

  test('next39 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    expect(bindingFromEvent(keyEvent({ key: 'g', code: 'KeyG', ctrlKey: true }))).toBe(
      EXPECTED['editor.action.gotoLine'],
    );
    expect(
      bindingFromEvent(keyEvent({ key: 'O', code: 'KeyO', ctrlKey: true, shiftKey: true })),
    ).toBe(EXPECTED['editor.action.quickOutline']);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'workbench.action.gotoLine',
        label: 'Go to line',
        category: 'Go',
        defaultBinding: '',
        handler: () => ran.push('workbench-goto-line'),
      }),
      registerCommand({
        id: 'editor.action.gotoLine',
        label: 'Go to line',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-goto-line'),
      }),
      registerCommand({
        id: 'workbench.action.gotoSymbol',
        label: 'Go to symbol',
        category: 'Go',
        defaultBinding: '',
        handler: () => ran.push('workbench-goto-symbol'),
      }),
      registerCommand({
        id: 'editor.action.quickOutline',
        label: 'Go to symbol in editor',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-quick-outline'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+g')).toBe(true);
      expect(handleBinding('mod+shift+o')).toBe(true);
      expect(ran).toEqual(['editor-goto-line', 'editor-quick-outline']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+g')).toBe(true);
      expect(handleBinding('mod+shift+o')).toBe(true);
      expect(ran).toEqual([
        'editor-goto-line',
        'editor-quick-outline',
        'workbench-goto-line',
        'workbench-goto-symbol',
      ]);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
