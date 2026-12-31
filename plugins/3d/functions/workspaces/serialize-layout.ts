import type { BlenderWorkspaces } from '../scene-types';

export function serializeLayout(state: BlenderWorkspaces): string {
  return JSON.stringify({
    layoutVersion: state.layoutVersion,
    activeWorkspaceId: state.activeWorkspaceId,
    workspaces: state.workspaces,
    preferences: state.preferences,
    theme: state.theme,
    quickFavourites: state.quickFavourites,
    favouritesMode: state.favouritesMode,
  });
}
