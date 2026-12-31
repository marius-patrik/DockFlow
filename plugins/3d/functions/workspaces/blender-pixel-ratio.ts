import type { BlenderWorkspacePreferences } from '../scene-types';
import { blenderResolutionScale } from './blender-resolution-scale';

/** Pixel-ratio cap from viewport quality (stock high = 2) × resolutionScale. */
export function blenderPixelRatio(prefs: BlenderWorkspacePreferences, dpr: number): number {
  const cap =
    prefs.viewport?.quality === 'low' ? 1 : prefs.viewport?.quality === 'medium' ? 1.5 : 2;
  return Math.min(dpr || 1, cap) * blenderResolutionScale(prefs);
}
