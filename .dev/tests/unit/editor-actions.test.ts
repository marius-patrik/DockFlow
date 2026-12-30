import { describe, expect, test } from 'bun:test';
import {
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
    expect(ids.length).toBe(37);
    for (const [id, label] of EDITOR_ACTION_COMMANDS) {
      // Monaco's find action id is actions.find, folding lives under
      // editor.fold*/editor.unfold*/editor.create*/editor.remove* and
      // cursor/word ops under bare cursor*/deleteWord*, not
      // editor.action.*.
      expect(
    id.startsWith('editor.action.') ||
          id.startsWith('editor.fold') ||
          id.startsWith('editor.unfold') ||
          id.startsWith('editor.createFolding') ||
          id.startsWith('editor.removeManual') ||
          id.startsWith('cursor') ||
          id.startsWith('deleteWord') ||
          id === 'actions.find',).toBe(true);
      expect(label.length).toBeGreaterThan(0);
    }
    expect(ids).toContain('editor.action.formatDocument');
    expect(ids).toContain('editor.action.marker.next');
  });
});
