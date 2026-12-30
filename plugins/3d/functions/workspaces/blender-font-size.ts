import type { BlenderWorkspacePreferences } from '../scene-types';
import { BLENDER_DEFAULT_FONT_SIZE_PX } from './builtin-layouts';

/** Viewport host font size px (stock 11). */
export function blenderFontSize(prefs: BlenderWorkspacePreferences): number {
  const value = prefs.fontSize;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(24, Math.max(8, value))
    : BLENDER_DEFAULT_FONT_SIZE_PX;
}
