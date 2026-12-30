import type { BlenderWorkspaces } from '../scene-types';

/** Snapshot the workspace list for layout undo (capped by preference). */
export function pushLayoutHistory(state: BlenderWorkspaces): void {
  state.history.undo.push(
    JSON.stringify({ workspaces: state.workspaces, activeWorkspaceId: state.activeWorkspaceId }),
  );
  const cap = state.preferences.system.undoSteps;
  if (state.history.undo.length > cap) {
    state.history.undo = state.history.undo.slice(-cap);
  }
  state.history.redo = [];
}
