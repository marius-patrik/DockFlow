import type { BlenderWorkspacePreferences } from '../scene-types';

/** Transform gizmo visibility from preferences (stock shown). */
export function blenderShowGizmos(prefs: BlenderWorkspacePreferences): boolean {
  return prefs.viewport?.showGizmos !== false;
}
