import type { BlenderWorkspacePreferences } from '../scene-types';

/** Hemisphere intensity per studio light (stock studio-city = 1.2). */
export function blenderStudioLightIntensity(prefs: BlenderWorkspacePreferences): number {
  switch (prefs.lights?.studioLight) {
    case 'studio-forest':
      return 1.0;
    case 'studio-sunset':
      return 1.45;
    default:
      return 1.2;
  }
}
