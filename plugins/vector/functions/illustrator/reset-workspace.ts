import { WORKSPACE_PRESETS, type WorkspacePreset } from './workspace';

/** Reset returns the preset a custom workspace was derived from. */
export function resetWorkspace(id: string): WorkspacePreset {
  return WORKSPACE_PRESETS.find((w) => w.id === id) ?? WORKSPACE_PRESETS[0];
}
