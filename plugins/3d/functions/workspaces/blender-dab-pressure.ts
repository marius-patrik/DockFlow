import type { BlenderWorkspacePreferences } from '../scene-types';

/** Sculpt dab pressure: tablet pressure off forces full pressure. */
export function blenderDabPressure(
  prefs: BlenderWorkspacePreferences,
  eventPressure: number,
): number {
  if (prefs.input?.tabletPressure === false) return 1;
  return eventPressure > 0 ? eventPressure : 1;
}
