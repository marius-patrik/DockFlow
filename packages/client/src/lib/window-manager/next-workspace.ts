import type { WindowsMeta, WorkspaceSlot } from './workspace-model';

/** Next free workspace (id + numeric name), desktop-style. */
export function nextWorkspace(meta: WindowsMeta): WorkspaceSlot {
  let n = meta.workspaces.length + 1;
  while (meta.workspaces.some((slot) => slot.id === `ws-${n}`)) n++;
  return {
    id: `ws-${n}`,
    name: String(n),
    blob: null,
    pendingPanels: [],
    tilingLayout: meta.tilingLayout,
  };
}
