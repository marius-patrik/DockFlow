/** Surface classes that can carry their own density (§J). */
export const DENSITY_SURFACES = ['chrome', 'lists', 'forms', 'agent'] as const;

export type DensitySurface = (typeof DENSITY_SURFACES)[number];

/** Per-surface density choice; `inherit` follows the global density. */
export type SurfaceDensity = 'inherit' | 'compact' | 'comfortable' | 'spacious';

/** Sanitised per-surface density; junk/missing inherits the global. */
export function resolveSurfaceDensity(value: unknown): SurfaceDensity {
  return value === 'compact' || value === 'comfortable' || value === 'spacious' ? value : 'inherit';
}
