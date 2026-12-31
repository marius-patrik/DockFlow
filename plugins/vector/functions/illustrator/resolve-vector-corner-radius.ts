import type { VectorPreferences } from './workspace';

/** Resolve the corner-radius preference itself: clamped to the
 * catalogue range 0–200, junk falls back to the catalogue default 9. */
export function resolveVectorCornerRadius(prefs: VectorPreferences): number {
  const value = prefs.general.cornerRadius;
  if (!Number.isFinite(value)) return 9;
  return Math.min(200, Math.max(0, value));
}
