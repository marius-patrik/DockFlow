import { describe, expect, test } from 'bun:test';
import {
  dispatchEditorAction,
  EDITOR_ACTION_COMMANDS,
  hasEditorActions,
  registerEditorActions,
  runEditorAction,
} from '@/lib/editor-actions';

describe('editor-action bus', () => {
  test('register, run on the named panel only, dispose', () => {
    const ran: string[] = [];
    const dispose = registerEditorActions('editor:a.ts', (actionId) => {
      ran.push(actionId);
      return actionId !== 'editor.action.unknown';
    });
    try {
      expect(hasEditorActions('editor:a.ts')).toBe(true);
      expect(runEditorAction('editor:a.ts', 'editor.action.formatDocument')).toBe(true);
      expect(runEditorAction('editor:a.ts', 'editor.action.unknown')).toBe(false);
      expect(runEditorAction('editor:b.ts', 'editor.action.formatDocument')).toBe(false);
      expect(runEditorAction(null, 'editor.action.formatDocument')).toBe(false);
      expect(ran).toEqual(['editor.action.formatDocument', 'editor.action.unknown']);
    } finally {
      dispose();
    }
    expect(hasEditorActions('editor:a.ts')).toBe(false);
    expect(runEditorAction('editor:a.ts', 'editor.action.formatDocument')).toBe(false);
  });

  test('re-registering a panel replaces the runner; stale dispose keeps the new one', () => {
    const disposeOld = registerEditorActions('editor', () => false);
    const disposeNew = registerEditorActions('editor', () => true);
    try {
      disposeOld();
      expect(runEditorAction('editor', 'editor.action.rename')).toBe(true);
    } finally {
      disposeNew();
    }
  });

  test('command table: unique VS Code editor ids with labels', () => {
    const ids = EDITOR_ACTION_COMMANDS.map(([id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(31);
    for (const [id, label] of EDITOR_ACTION_COMMANDS) {
      // Monaco ids: editor.action.* plus core command ids (tab, outdent,
      // cancelSelection, removeSecondaryCursors, accept*Suggestion,
      // cursorLineStartSelect) and actions.find.
      expect(
    id.startsWith('editor.action.') ||
          id === 'actions.find' ||
          id === 'tab' ||
          id === 'outdent' ||
          id === 'cancelSelection' ||
          id === 'removeSecondaryCursors' ||
          id === 'acceptSelectedSuggestion' ||
          id === 'acceptAlternativeSelectedSuggestion' ||
          id === 'cursorLineStartSelect',).toBe(true);
      expect(label.length).toBeGreaterThan(0);
    }
    expect(ids).toContain('editor.action.formatDocument');
    expect(ids).toContain('editor.action.marker.next');
  });

  test('dispatch: actions run directly, core commands go through trigger, unknown declines', () => {
    const calls: string[] = [];
    const editor = {
      focus: () => calls.push('focus'),
      getAction: (id: string) =>
        id === 'editor.action.formatDocument' ? { run: () => calls.push(`run:${id}`) } : null,
      trigger: (_source: string, id: string) => calls.push(`trigger:${id}`),
    };
    expect(dispatchEditorAction(editor, 'editor.action.formatDocument')).toBe(true);
    // toggleFind* / undo / goTo*Reference are Monaco editor commands /
    // command-registry entries, not getAction actions.
    expect(dispatchEditorAction(editor, 'toggleFindRegex')).toBe(true);
    expect(dispatchEditorAction(editor, 'undo')).toBe(true);
    expect(dispatchEditorAction(editor, 'goToNextReference')).toBe(true);
    expect(dispatchEditorAction(editor, 'editor.action.unknown')).toBe(false);
    expect(calls).toEqual([
      'focus',
      'run:editor.action.formatDocument',
      'focus',
      'trigger:toggleFindRegex',
      'focus',
      'trigger:undo',
      'focus',
      'trigger:goToNextReference',
    ]);
  });
});
