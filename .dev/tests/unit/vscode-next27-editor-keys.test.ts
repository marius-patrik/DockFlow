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
const ZED_YAML = '.data/resourcepacks/zed/profiles/keybindings.yaml';

type KeymapDoc = { settings: Record<string, Record<string, string>> };

function keymap(path: string): KeymapDoc['settings'] {
  const doc = path.endsWith('.yaml')
    ? (parseYaml(readFileSync(path, 'utf8')) as KeymapDoc)
    : (JSON.parse(readFileSync(path, 'utf8')) as KeymapDoc);
  return doc.settings;
}

/** VS Code defaults for the next27 editor long tail. */
const EXPECTED = {
  'editor.action.jumpToBracket': 'mod+shift+\\',
  'editor.action.addCommentLine': 'mod+k mod+c',
  'editor.action.removeCommentLine': 'mod+k mod+u',
  'editor.foldAll': 'mod+k mod+0',
  'editor.unfoldAll': 'mod+k mod+j',
  'editor.toggleFold': 'mod+k mod+l',
  'editor.foldRecursively': 'mod+k mod+[',
  'editor.unfoldRecursively': 'mod+k mod+]',
  'editor.action.insertCursorAtEndOfEachLineSelected': 'alt+shift+i',
  'editor.action.changeAll': 'mod+f2',
  'editor.action.moveSelectionToNextFindMatch': 'mod+k mod+d',
  'editor.action.revealDefinitionAside': 'mod+k f12',
  'editor.action.goToImplementation': 'mod+f12',
  'editor.action.marker.nextInFiles': 'alt+f8',
  'editor.action.marker.prevInFiles': 'alt+shift+f8',
  'editor.action.smartSelect.expand': 'alt+shift+arrowright',
  'editor.action.smartSelect.shrink': 'alt+shift+arrowleft',
  expandLineSelection: 'mod+l',
  cursorUndo: 'mod+u',
} as const;

/** Shared keys keep their shell meaning off-editor. */
const WHEN_CLAUSES: Record<string, string> = {
  'editor.action.smartSelect.expand': 'editorTextFocus',
  'editor.action.smartSelect.shrink': 'editorTextFocus',
  expandLineSelection: 'editorTextFocus',
  cursorUndo: 'editorTextFocus',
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

describe('vscode next27 editor keys (§16/§30)', () => {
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

  test('next27 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const altShiftI = keyEvent({ key: 'I', code: 'KeyI', altKey: true, shiftKey: true });
    expect(bindingFromEvent(altShiftI)).toBe(
      EXPECTED['editor.action.insertCursorAtEndOfEachLineSelected'],
    );
    const ctrlF2 = keyEvent({ key: 'F2', code: 'F2', ctrlKey: true });
    expect(bindingFromEvent(ctrlF2)).toBe(EXPECTED['editor.action.changeAll']);
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'omnibar.focus',
        label: 'Focus omnibar',
        category: 'View',
        defaultBinding: 'mod+l',
        handler: () => ran.push('omnibar'),
      }),
      registerCommand({
        id: 'expandLineSelection',
        label: 'Expand line selection',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('expand-line'),
      }),
      registerCommand({
        id: 'document.underline',
        label: 'Underline',
        category: 'Document',
        defaultBinding: 'mod+u',
        handler: () => ran.push('underline'),
      }),
      registerCommand({
        id: 'cursorUndo',
        label: 'Cursor undo',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('cursor-undo'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+l', true)).toBe(true);
      expect(handleBinding('mod+u', true)).toBe(true);
      expect(ran).toEqual(['expand-line', 'cursor-undo']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+l')).toBe(true);
      expect(handleBinding('mod+u')).toBe(true);
      expect(ran).toEqual(['expand-line', 'cursor-undo', 'omnibar', 'underline']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });

  test('zed keymap spells every binding the way the matcher produces it', () => {
    const settings = keymap(ZED_YAML);
    const overrides = settings['keybindings.overrides'] ?? {};
    for (const binding of Object.values(overrides)) {
      if (!binding) continue;
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    expect(overrides['editor.action.formatDocument']).toBe('alt+shift+f');
    expect(overrides['editor.action.copyLinesDownAction']).toBe('alt+shift+arrowdown');
    expect(overrides['workbench.action.terminal.toggleTerminal']).toBe('mod+`');
    expect(overrides['workbench.action.navigateBack']).toBe('mod+-');
    expect(overrides['workbench.action.navigateForward']).toBe('mod+shift+-');
    expect(settings['keybindings.whenClauses']).toEqual({
      'workbench.action.navigateBack': 'editorTextFocus',
    });

    const altShiftF = keyEvent({ key: 'F', code: 'KeyF', altKey: true, shiftKey: true });
    expect(bindingFromEvent(altShiftF)).toBe(overrides['editor.action.formatDocument'] ?? null);
    const ctrlMinus = keyEvent({ key: '-', code: 'Minus', ctrlKey: true });
    expect(bindingFromEvent(ctrlMinus)).toBe(overrides['workbench.action.navigateBack'] ?? null);
    const ctrlBacktick = keyEvent({ key: '`', code: 'Backquote', ctrlKey: true });
    expect(bindingFromEvent(ctrlBacktick)).toBe(
      overrides['workbench.action.terminal.toggleTerminal'] ?? null,
    );
  });

  test('zed mod+- navigates in the editor and zooms elsewhere', () => {
    const settings = keymap(ZED_YAML);
    const overrides = settings['keybindings.overrides'] ?? {};
    // The matcher cannot tell ctrl from mod, so navigate-back shares
    // zoom-out's key; that shared key is the only duplicate claim.
    const claims = new Map<string, string[]>();
    for (const [id, binding] of Object.entries(overrides)) {
      if (!binding) continue;
      claims.set(binding, [...(claims.get(binding) ?? []), id]);
    }
    const shared = [...claims.entries()].filter(([, ids]) => ids.length > 1);
    expect(shared).toEqual([
      ['mod+-', ['workbench.action.zoomOut', 'workbench.action.navigateBack']],
    ]);

    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'workbench.action.zoomOut',
        label: 'Zoom out',
        category: 'View',
        defaultBinding: '',
        handler: () => ran.push('zoom-out'),
      }),
      registerCommand({
        id: 'workbench.action.navigateBack',
        label: 'Go back',
        category: 'Go',
        defaultBinding: '',
        handler: () => ran.push('navigate-back'),
      }),
    ];
    try {
      setBindingOverrides(overrides);
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+-', true)).toBe(true);
      setContextKey('editorTextFocus', false);
      expect(handleBinding('mod+-')).toBe(true);
      expect(ran).toEqual(['navigate-back', 'zoom-out']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
