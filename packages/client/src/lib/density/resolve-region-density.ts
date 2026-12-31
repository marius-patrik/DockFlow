import { resolveSurfaceDensity, type SurfaceDensity } from './resolve-surface-density';

/** Shell regions that can carry their own density (§B). */
export const DENSITY_REGIONS = ['sidebar', 'titlebar', 'statusbar', 'main'] as const;

export type DensityRegion = (typeof DENSITY_REGIONS)[number];

/** Per-region density choice; `inherit` follows global/surface density. */
export type RegionDensity = SurfaceDensity;

/** Sanitised per-region density; junk/missing inherits. */
export function resolveRegionDensity(value: unknown): RegionDensity {
  return resolveSurfaceDensity(value);
}
