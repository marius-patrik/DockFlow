import type { BlenderWorkspace, BlenderWorkspaces } from '../scene-types';

export function activeWorkspace(state: BlenderWorkspaces): BlenderWorkspace {
  return (
    state.workspaces.find((w) => w.id === state.activeWorkspaceId) ??
    (state.workspaces[0] as BlenderWorkspace)
  );
}
