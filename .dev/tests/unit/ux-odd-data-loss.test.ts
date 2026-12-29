import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { nextSaveState } from '../../../packages/client/src/lib/save-state/next-save-state';
import { pendingSyncConflict } from '../../../packages/client/src/lib/sync-conflict/pending-sync-conflict';
import { saveLayoutWithConflictChoice } from '../../../packages/client/src/lib/sync-conflict/save-layout-with-conflict-choice';
import { isUndoShortcut } from '../../../packages/client/src/lib/undo/is-undo-shortcut';
import { restorePatch } from '../../../packages/client/src/lib/undo/restore-patch';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('nextSaveState (per-surface saved state, UX §12)', () => {
  test('edit → unsaved, save → saving → saved, failure stays visible', () => {
    expect(nextSaveState('saved', 'edit')).toBe('unsaved');
    expect(nextSaveState('unsaved', 'save-start')).toBe('saving');
    expect(nextSaveState('saving', 'save-success')).toBe('saved');
    expect(nextSaveState('saving', 'save-failure')).toBe('error');
    expect(nextSaveState('error', 'edit')).toBe('unsaved');
  });

  test('document, diagram and settings each show their own state', () => {
    expect(read('packages/client/src/panels/document-panel-toolbar.ts')).toContain('saveStatus');
    expect(read('packages/client/src/components/flow/use-flow-contributions.ts')).toContain(
      'saveState',
    );
    expect(read('packages/client/src/panels/SettingsPanel/use-settings-panel.tsx')).toContain(
      'Unsaved changes',
    );
  });
});

describe('undo matrix (UX §12)', () => {
  test('restorePatch inverts exactly the touched keys', () => {
    expect(restorePatch({ a: 1, b: 2 }, { a: 9, c: 3 })).toEqual({ a: 1, c: undefined });
  });

  test('mod+z scope: editable targets keep native undo', () => {
    const modZ = { key: 'z', metaKey: true, ctrlKey: false, shiftKey: false, altKey: false };
    expect(isUndoShortcut(modZ, false)).toBe(true);
    expect(isUndoShortcut(modZ, true)).toBe(false);
    expect(isUndoShortcut({ ...modZ, shiftKey: true }, false)).toBe(false);
    expect(isUndoShortcut({ ...modZ, metaKey: false }, false)).toBe(false);
  });

  test('profile switch, context-menu edit and settings revert offer undo', () => {
    expect(read('packages/client/src/components/profile-patch-undo.ts')).toContain('showUndoToast');
    expect(read('packages/client/src/components/ContextMenuEditor.tsx')).toContain(
      'context-menu-edit-undo',
    );
    expect(read('packages/client/src/panels/SettingsPanel.tsx')).toContain('isUndoShortcut');
    expect(read('packages/client/src/components/settings/SettingsHistoryView.tsx')).toContain(
      'onRevert',
    );
  });
});

describe('destructive confirmations (UX §12)', () => {
  test('vault deletion requires typed confirmation', () => {
    const panel = read('packages/client/src/panels/KeychainPanel/use-keychain-panel.tsx');
    expect(panel).toContain('requireTypedText');
    expect(panel).toContain('keychain.vault.delete');
  });

  test('form recovery adopted on commit message and DB row form', () => {
    expect(read('packages/client/src/components/SourceControl.tsx')).toContain(
      "useFormRecovery('commit-message'",
    );
    expect(read('packages/client/src/components/database/row-form-dialog.tsx')).toContain(
      'useFormRecovery(',
    );
  });
});

describe('layout sync conflict choice (UX §12)', () => {
  test('a differing server layout records a pending choice, overwriting neither side', async () => {
    const conflict = Object.assign(new Error('conflict'), { data: { code: 'CONFLICT' } });
    await expect(
      saveLayoutWithConflictChoice(
        async () => {
          throw conflict;
        },
        async () => ({ data: { panels: ['server'] }, updatedAt: '2026-12-29T00:00:00Z' }),
        { panels: ['mine'] },
        '2026-12-28T00:00:00Z',
      ),
    ).rejects.toBe(conflict);
    const pending = pendingSyncConflict();
    expect(pending?.kind).toBe('layout');
    expect(pending?.entries.map((entry) => entry.key)).toEqual(['panels']);
  });

  test('an identical server layout adopts its base without asking', async () => {
    const conflict = Object.assign(new Error('conflict'), { data: { code: 'CONFLICT' } });
    const outcome = await saveLayoutWithConflictChoice(
      async () => {
        throw conflict;
      },
      async () => ({ data: { panels: ['same'] }, updatedAt: '2026-12-29T00:00:00Z' }),
      { panels: ['same'] },
      undefined,
    );
    expect(outcome).toEqual({ updatedAt: '2026-12-29T00:00:00Z', outcome: 'already-synced' });
  });
});
