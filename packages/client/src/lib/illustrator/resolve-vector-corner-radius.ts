import type { VectorPreferences } from './workspace';

/**
 * General preferences (§23): corner radius is the default radius for
 * newly drawn rounded rectangles, clamped to the catalogue range
 * (0–200 pt); a corrupt/non-finite value falls back to the 9 pt
 * catalogue default.
 */
export function resolveVectorCornerRadius(prefs: VectorPreferences): number {
  const value = prefs.general.cornerRadius;
  if (!Number.isFinite(value)) return 9;
  return Math.min(200, Math.max(0, value));
}
