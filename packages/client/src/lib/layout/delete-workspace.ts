import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { canDeleteWorkspace } from '@/lib/window-manager/can-delete-workspace';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function deleteWorkspace(id: string): boolean {
  if (!canDeleteWorkspace(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    workspaces: windowsMeta.workspaces.filter((slot) => slot.id !== id),
    // Rules pointing at the deleted workspace lose it, never retarget.
    rules: windowsMeta.rules.map((rule) =>
      rule.workspaceId === id ? omitUndefined({ ...rule, workspaceId: undefined }) : rule,
    ),
  });
  saveLayout();
  return true;
}
