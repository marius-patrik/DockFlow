import type { BlenderWorkspacePreferences } from '../scene-types';

/** Tone exposure from colour management (stock exposure 0, gamma 1 = 1). */
export function blenderToneExposure(prefs: BlenderWorkspacePreferences): number {
  const exposure = prefs.colourManagement?.exposure ?? 0;
  const gamma = prefs.colourManagement?.gamma ?? 1;
  const value = 2 ** exposure * (gamma > 0 ? gamma : 1);
  return Number.isFinite(value) ? Math.min(8, Math.max(0.125, value)) : 1;
}
