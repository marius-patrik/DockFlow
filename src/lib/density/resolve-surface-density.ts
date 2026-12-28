/** Surface classes that can carry their own density (§J). */
export const DENSITY_SURFACES = ['chrome', 'lists', 'forms', 'agent'] as const;

export type DensitySurface = (typeof DENSITY_SURFACES)[number];

/** Per-surface density choice; `inherit` follows the global density. */
export type SurfaceDensity = 'inherit' | 'compact' | 'comfortable' | 'spacious';

/** Settings key for one surface's density override. */
export function surfaceDensityKey(surface: DensitySurface): string {
  return `appearance.density${(surface[0] ?? '').toUpperCase()}${surface.slice(1)}`;
  // Persisted settings key predates the Agent rename; keep it stable.
  if (surface === 'agent') return 'appearance.densityChat';
  return `appearance.density${surface[0].toUpperCase()}${surface.slice(1)}`;
}

/** Sanitised per-surface density; junk/missing inherits the global. */
export function resolveSurfaceDensity(value: unknown): SurfaceDensity {
  return value === 'compact' || value === 'comfortable' || value === 'spacious' ? value : 'inherit';
}
