import type { CadAppearance, CadDesign } from '../cad-types';
import { bodyMaterial } from './body-material';
import { findAppearance } from './find-appearance';
import { DEFAULT_APPEARANCE } from './materials';

/**
 * Effective appearance: face override wins, then the synced material
 * appearance when follow-material is on, then the body appearance.
 * Removing a face override therefore returns to the body appearance.
 */
export function resolveAppearance(design: CadDesign, faceIndex?: number): CadAppearance {
  if (faceIndex !== undefined) {
    const override = findAppearance(design, design.faceAppearanceIds?.[String(faceIndex)]);
    if (override) return override;
  }
  if (design.appearanceFollowsMaterial) {
    const synced = findAppearance(design, bodyMaterial(design)?.appearanceId);
    if (synced) return synced;
  }
  return findAppearance(design, design.bodyAppearanceId) ?? DEFAULT_APPEARANCE;
}
