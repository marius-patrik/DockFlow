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
 * VS Code defaults for the next35 fold-level / peek-implementation /
 * inline-suggestion tail, verified against bundled monaco-editor
 * 0.58 (folding.js FoldLevelAction chord CtrlCmd+K CtrlCmd+1..7,
 * goToCommands.js peekImplementation CtrlCmd+Shift+F12,
 * inlineCompletions commands.js showNext/showPrevious Alt+]/Alt+[).
 */
const EXPECTED = {
  'editor.foldLevel1': 'mod+k mod+1',
  'editor.foldLevel2': 'mod+k mod+2',
  'editor.foldLevel3': 'mod+k mod+3',
  'editor.foldLevel4': 'mod+k mod+4',
  'editor.foldLevel5': 'mod+k mod+5',
  'editor.foldLevel6': 'mod+k mod+6',
  'editor.foldLevel7': 'mod+k mod+7',
  'editor.action.peekImplementation': 'mod+shift+f12',
  'editor.action.inlineSuggest.showNext': 'alt+]',
  'editor.action.inlineSuggest.showPrevious': 'alt+[',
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

describe('vscode next35 editor keys (§16/§30)', () => {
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

  test('next35 bindings claim no key twice in the vscode keymap', () => {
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

  test('next35 bindings are spelled the way the matcher produces them', () => {
    for (const binding of Object.values(EXPECTED)) {
      expect(normalizeVscodeKey(binding)).toBe(binding);
    }
    const chordFirst = keyEvent({ key: 'k', code: 'KeyK', ctrlKey: true });
    expect(bindingFromEvent(chordFirst)).toBe('mod+k');
    const chordSecond = keyEvent({ key: '1', code: 'Digit1', ctrlKey: true });
    expect(bindingFromEvent(chordSecond)).toBe('mod+1');
    const peek = keyEvent({ key: 'F12', code: 'F12', ctrlKey: true, shiftKey: true });
    expect(bindingFromEvent(peek)).toBe(EXPECTED['editor.action.peekImplementation']);
    // macOS Option+] composes a character; the physical code wins.
    const showNext = keyEvent({ key: '‘', code: 'BracketRight', altKey: true });
    expect(bindingFromEvent(showNext)).toBe(EXPECTED['editor.action.inlineSuggest.showNext']);
    const showPrevious = keyEvent({ key: '“', code: 'BracketLeft', altKey: true });
    expect(bindingFromEvent(showPrevious)).toBe(
      EXPECTED['editor.action.inlineSuggest.showPrevious'],
    );
    // Shift+] is '}' as a character, ']' as a binding.
    const shiftBracket = keyEvent({
      key: '}',
      code: 'BracketRight',
      ctrlKey: true,
      shiftKey: true,
    });
    expect(bindingFromEvent(shiftBracket)).toBe('mod+shift+]');
  });

  test('when-clauses keep shared keys on their own surface', () => {
    const settings = keymap(VSCODE_YAML);
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'video.next-chapter',
        label: 'Next chapter',
        category: 'Video',
        defaultBinding: 'alt+]',
        handler: () => ran.push('video-next'),
      }),
      registerCommand({
        id: 'editor.action.inlineSuggest.showNext',
        label: 'Show next inline suggestion',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-inline-next'),
      }),
      registerCommand({
        id: 'editor.action.peekImplementation',
        label: 'Peek implementations',
        category: 'Editor',
        defaultBinding: '',
        handler: () => ran.push('editor-peek-implementation'),
      }),
    ];
    try {
      setBindingOverrides(settings['keybindings.overrides'] ?? {});
      setWhenClauseOverrides(settings['keybindings.whenClauses'] ?? {});

      setContextKey('editorTextFocus', true);
      expect(handleBinding('alt+]')).toBe(true);
      expect(handleBinding('mod+shift+f12')).toBe(true);
      expect(ran).toEqual(['editor-inline-next', 'editor-peek-implementation']);

      setContextKey('editorTextFocus', false);
      expect(handleBinding('alt+]')).toBe(true);
      expect(ran).toEqual(['editor-inline-next', 'editor-peek-implementation', 'video-next']);
    } finally {
      setBindingOverrides({});
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});
