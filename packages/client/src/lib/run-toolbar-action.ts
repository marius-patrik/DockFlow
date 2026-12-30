import { flattenToolbarActions } from './flatten-toolbar-actions';
import { mergedFor } from './toolbar-merged-for';

/** Run a registered action of a named panel by id. */
export function runToolbarAction(panelId: string | null, actionId: string): boolean {
  const leaves = flattenToolbarActions(mergedFor(panelId));
  const found = leaves.find(({ action }) => action.id === actionId && !action.disabled);
  if (!found) return false;
  found.action.onSelect?.();
  return true;
}
