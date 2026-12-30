import type { BlenderWorkspacePreferences } from '../scene-types';

/** Sculpt/lasso sample spacing scale from drag threshold (stock 3px). */
export function blenderDragThresholdScale(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.input?.dragThreshold;
  return typeof value === 'number' && value > 0 ? Math.min(10, Math.max(0.25, value / 3)) : 1;
}
