import type { BlenderWorkspacePreferences } from '../scene-types';

/** Orbit style: trackball frees panning + faster rotate; turntable stock. */
export function blenderOrbitStyle(prefs: BlenderWorkspacePreferences): {
  screenSpacePanning: boolean;
  rotateSpeed: number;
} {
  return prefs.navigation?.orbitStyle === 'trackball'
    ? { screenSpacePanning: true, rotateSpeed: 1.4 }
    : { screenSpacePanning: false, rotateSpeed: 1 };
}
