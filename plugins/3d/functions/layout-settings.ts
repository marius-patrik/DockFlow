/**
 * Blender layout settings, closable subset for per-account sync:
 * the viewport/tool layout choices that restore safely on any
 * device (gizmo mode, edit select mode, renderer kind, knife tool
 * settings, restore-workspace-on-open toggle). The full workspace
 * layout syncs separately (workspace-layout-settings). Scene,
 * selection, brushes and modal operator state
 * stay session/scene state. Sidebar width already syncs via
 * PanelSidebar.
 */
export interface BlenderLayoutSettings {
  gizmoMode: 'translate' | 'rotate' | 'scale';
  editSelectMode: 'vertex' | 'edge' | 'face';
  rendererKind: 'webgpu' | 'webgl';
  knifeCutThrough: boolean;
  knifeSnap: 'none' | 'vertex' | 'midpoint';
  knifeAngleSnap: boolean;
  /** Restore the account workspace layout when a scene opens. */
  restoreWorkspaceOnOpen: boolean;
}

export const BLENDER_LAYOUT_MIRROR_KEY = 'dockflow:blender:layout';

export function defaultBlenderLayoutSettings(): BlenderLayoutSettings {
  return {
    gizmoMode: 'translate',
    editSelectMode: 'face',
    rendererKind: 'webgpu',
    knifeCutThrough: false,
    knifeSnap: 'none',
    knifeAngleSnap: false,
    restoreWorkspaceOnOpen: true,
  };
}

/** Validate an unknown synced/mirrored value; null when unusable. */
export function parseBlenderLayoutSettings(value: unknown): BlenderLayoutSettings | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const defaults = defaultBlenderLayoutSettings();
  return {
    gizmoMode:
      record.gizmoMode === 'rotate' || record.gizmoMode === 'scale'
        ? record.gizmoMode
        : defaults.gizmoMode,
    editSelectMode:
      record.editSelectMode === 'vertex' || record.editSelectMode === 'edge'
        ? record.editSelectMode
        : defaults.editSelectMode,
    rendererKind: record.rendererKind === 'webgl' ? 'webgl' : defaults.rendererKind,
    knifeCutThrough: record.knifeCutThrough === true,
    knifeSnap:
      record.knifeSnap === 'vertex' || record.knifeSnap === 'midpoint'
        ? record.knifeSnap
        : defaults.knifeSnap,
    knifeAngleSnap: record.knifeAngleSnap === true,
    // Records synced before the toggle existed restore by default.
    restoreWorkspaceOnOpen: record.restoreWorkspaceOnOpen !== false,
  };
}
