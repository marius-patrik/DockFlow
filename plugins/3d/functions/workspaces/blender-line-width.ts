import type { BlenderWorkspacePreferences } from '../scene-types';

/** Overlay line/point size scale (stock lineWidth 1). */
export function blenderLineWidth(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.lineWidth;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(4, Math.max(0.5, value))
    : 1;
}
