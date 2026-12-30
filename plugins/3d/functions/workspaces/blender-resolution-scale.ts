import type { BlenderWorkspacePreferences } from '../scene-types';

/**
 * Viewport pixel-ratio multiplier from preferences (stock 1 = the
 * old fixed min(devicePixelRatio, 2) cap, scaled by this factor).
 */
export function blenderResolutionScale(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.resolutionScale;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(4, Math.max(0.25, value))
    : 1;
}
