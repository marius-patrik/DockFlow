import type { BlenderSceneDocument, BlenderWorkspaces } from '../scene-types';

export function statusBar(document: BlenderSceneDocument, state: BlenderWorkspaces) {
  let vertices = 0;
  let faces = 0;
  let triangles = 0;
  for (const object of document.objects) {
    if (object.mesh) {
      vertices += object.mesh.vertices.length;
      faces += object.mesh.faces.length;
      triangles += object.mesh.faces.reduce((sum, face) => sum + Math.max(0, face.length - 2), 0);
    }
  }
  return {
    objects: document.objects.length,
    vertices,
    faces,
    triangles,
    activeTool: state.status.activeTool,
    toolHint: `${state.status.activeTool} tool — Q favourites, Z shading, F3 search`,
    jobLabel: state.status.jobLabel,
    jobProgress: state.status.jobProgress,
    memoryBytes: JSON.stringify(document).length,
    version: 'Dockflow 3D (Blender parity)',
    dirty: state.status.dirty,
    saveState: state.status.saveState,
    autosaveAt: state.status.autosaveAt,
    canUndo: state.history.undo.length > 0,
    canRedo: state.history.redo.length > 0,
    revision: state.revision,
    panelCount: state.panels.length,
  };
}
