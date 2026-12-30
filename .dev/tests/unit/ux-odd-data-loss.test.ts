import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pendingSyncConflict } from '../../../packages/client/src/lib/sync-conflict/pending-sync-conflict';
import { saveLayoutWithConflictChoice } from '../../../packages/client/src/lib/sync-conflict/save-layout-with-conflict-choice';
import { isUndoShortcut } from '../../../packages/client/src/lib/undo/is-undo-shortcut';
import { restorePatch } from '../../../packages/client/src/lib/undo/restore-patch';
import { nextSaveState } from '../../../packages/lib/src/save-state/next-save-state';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.resolve(import.meta.dir, '../../..');
const structure = (file: string) => tsStructure(readFileSync(path.join(root, file), 'utf8'));

describe('nextSaveState (per-surface saved state, UX §12)', () => {
  test('edit → unsaved, save → saving → saved, failure stays visible', () => {
    expect(nextSaveState('saved', 'edit')).toBe('unsaved');
    expect(nextSaveState('unsaved', 'save-start')).toBe('saving');
    expect(nextSaveState('saving', 'save-success')).toBe('saved');
    expect(nextSaveState('saving', 'save-failure')).toBe('error');
    expect(nextSaveState('error', 'edit')).toBe('unsaved');
  });

  test('document, diagram and settings each show their own state', () => {
    const documentToolbar = structure('packages/client/src/panels/document-panel-toolbar.ts');
    expect(documentToolbar.identifiers).toContain('saveStatus');
    expect(
      documentToolbar.comparisons.filter((entry) => entry.startsWith('saveStatus ===')),
    ).toEqual(["saveStatus === 'error'", "saveStatus === 'saving'", "saveStatus === 'unsaved'"]);
    const flow = structure('plugins/diagram/components/flow/use-flow-contributions.ts');
    expect(flow.imports).toContain('@dockflow/lib/save-state/next-save-state:SaveState');
    expect(flow.identifiers).toContain('saveState');
    expect(
      structure('plugins/preferences/components/SettingsPanel/use-settings-panel.tsx')
        .stringLiterals,
    ).toContain('Unsaved changes');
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
    const profile = structure('packages/client/src/components/profile-patch-undo.ts');
    expect(profile.imports).toContain('./undo-toast:showUndoToast');
    expect(profile.calls).toContain('showUndoToast');
    const contextMenu = structure('packages/client/src/components/ContextMenuEditor.tsx');
    expect(contextMenu.calls).toContain('showUndoToast');
    expect(contextMenu.stringLiterals).toContain('context-menu-edit-undo');
    const settings = structure('plugins/preferences/components/SettingsPanel.tsx');
    expect(settings.imports).toContain('@dockflow/lib/undo/is-undo-shortcut:isUndoShortcut');
    expect(settings.calls).toContain('isUndoShortcut');
    expect(settings.jsxUsages).toContain('SettingsHistoryView onRevert={updateValue}');
    const history = structure('plugins/preferences/components/settings/SettingsHistoryView.tsx');
    expect(history.identifiers).toContain('onRevert');
    expect(history.calls).toContain('onRevert');
  });
});

describe('destructive confirmations (UX §12)', () => {
  test('vault deletion requires typed confirmation', () => {
    const panel = structure('packages/client/src/panels/KeychainPanel/use-keychain-panel.tsx');
    expect(panel.identifiers).toContain('requireTypedText');
    expect(panel.calls).toContain("t('dataLoss.deleteVaultAction')");
    expect(panel.memberChains).toContain('client.keychain.vault.delete.mutate');
  });

  test('form recovery adopted on commit message and DB row form', () => {
    const sourceControl = structure('packages/client/src/components/SourceControl.tsx');
    expect(sourceControl.imports).toContain('@/components/use-form-recovery:useFormRecovery');
    expect(sourceControl.calls).toContain("useFormRecovery('commit-message')");
    const rowForm = structure('packages/client/src/components/database/row-form-dialog.tsx');
    expect(rowForm.imports).toContain('@/components/use-form-recovery:useFormRecovery');
    expect(rowForm.calls).toContain('useFormRecovery');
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
    expect(outcome).toEqual({
      updatedAt: '2026-12-29T00:00:00Z',
      version: null,
      outcome: 'already-synced',
    });
  });
});
