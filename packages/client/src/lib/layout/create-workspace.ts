import { nextWorkspace } from '@/lib/window-manager/next-workspace';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { switchWorkspace } from './switch-workspace';

export function createWorkspace(): string {
  const slot = nextWorkspace(windowsMeta);
  setWindowsMeta({ ...windowsMeta, workspaces: [...windowsMeta.workspaces, slot] });
  switchWorkspace(slot.id);
  return slot.id;
}
