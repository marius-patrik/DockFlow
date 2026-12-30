/**
 * Global-toolbar focused-target registry checks
 * (.agents/notes/requirements/global-toolbar.md). Run: bun .dev/scripts/toolbar-focus-smoke.ts
 */

import { getToolbarFocus } from '../../packages/client/src/lib/get-toolbar-focus';
import { mergeFocusedActions } from '../../packages/client/src/lib/merge-focused-actions';
import { removeToolbarFocus } from '../../packages/client/src/lib/remove-toolbar-focus';
import type { ToolbarAction } from '../../packages/client/src/lib/toolbar';
import { upsertToolbarFocus } from '../../packages/client/src/lib/upsert-toolbar-focus';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} - ${name}`);
  if (!condition) failures += 1;
}

const action = (id: string): ToolbarAction => ({ id, label: id, onSelect: () => {} });

// Most recent identity wins; same-identity refresh keeps its place.
upsertToolbarFocus('a', {
  panelId: 'files',
  key: 'file:a.ts',
  type: 'file',
  label: 'a.ts',
  actions: [action('file.rename')],
});
check('first focus is current', getToolbarFocus()?.key === 'file:a.ts');
upsertToolbarFocus('b', {
  panelId: 'data',
  key: 'db-cell:users.id:1',
  type: 'db-cell',
  label: 'users.id',
  actions: [action('db.cell.copy')],
});
check('newer identity wins', getToolbarFocus()?.panelId === 'data');
upsertToolbarFocus('a', {
  panelId: 'files',
  key: 'file:a.ts',
  type: 'file',
  label: 'a.ts',
  actions: [action('file.rename'), action('file.delete')],
});
check('same-identity refresh does not steal focus', getToolbarFocus()?.panelId === 'data');
upsertToolbarFocus('a', {
  panelId: 'files',
  key: 'file:b.ts',
  type: 'file',
  label: 'b.ts',
  actions: [],
});
check('identity change becomes current', getToolbarFocus()?.key === 'file:b.ts');
upsertToolbarFocus('a', null);
check('clearing current falls back to previous', getToolbarFocus()?.panelId === 'data');
removeToolbarFocus('b');
check('empty registry is null', getToolbarFocus() === null);

// Merge: focused first, focused ids win, separator between layers.
const merged = mergeFocusedActions(
  [action('edit.undo'), action('document.bold')],
  [action('file.save'), action('edit.undo')],
);
check(
  'focused actions first, deduped by id',
  merged.map((entry) => entry.id).join(',') === 'edit.undo,document.bold,file.save',
);
check('separator before first panel action', merged[2]?.separatorBefore === true);
check('no focus returns panel actions untouched', mergeFocusedActions([], merged) === merged);
check('focus-only returns focused actions', mergeFocusedActions([action('x')], []).length === 1);

if (failures > 0) {
  console.error(`${failures} toolbar-focus smoke check(s) failed`);
  process.exit(1);
}
console.log('toolbar-focus smoke: all ok');
