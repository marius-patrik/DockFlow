import type { BlenderWorkspacePreferences } from '../scene-types';

export function blenderZoomToMouse(prefs: BlenderWorkspacePreferences): boolean {
  return prefs.navigation?.zoomToMouse !== false;
}
