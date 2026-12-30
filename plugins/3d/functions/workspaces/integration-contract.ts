import type { BlenderWorkspaces } from '../scene-types';
import { activeWorkspace } from './active-workspace';
import { SEARCH_CATALOGUE } from './workspaces-catalogue';

/** Dockflow shell contract contributions of the active workspace. */
export function integrationContract(state: BlenderWorkspaces) {
  const workspace = activeWorkspace(state);
  return {
    panel: 'blender',
    titlebarToolbar: ['workspace.switch', 'area.split', 'layout.undo', 'layout.redo', 'file.save'],
    contextMenuTargets: workspace.areas.map((area) => `blender-area:${area.type}`),
    omnibarCommands: SEARCH_CATALOGUE.filter((e) => e.kind === 'operator').map(
      (e) => `blender.${e.id}`,
    ),
    sidebarSections: [
      'workspaces',
      'scripting',
      'tracking',
      'sequencer',
      'rendering',
      'greasePencil',
      'animation',
      'properties',
    ],
    activeWorkspace: workspace.name,
    editorTypesInUse: [...new Set(workspace.areas.map((area) => area.type))],
  };
}
