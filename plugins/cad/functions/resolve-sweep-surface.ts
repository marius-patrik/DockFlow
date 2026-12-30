import type { CadSweepSurfaceFeature } from '../cad-types';
import { cleanPolyline } from './clean-polyline';
import type { ResolvedSweepSurface, Vec3 } from './surfaces';
import { sweepSections } from './sweep-sections';

export function resolveSweepSurface(
  feature: Partial<CadSweepSurfaceFeature>,
): ResolvedSweepSurface {
  const warnings: string[] = [];
  const profile = cleanPolyline(feature.profile);
  const path = cleanPolyline(feature.path);
  if (profile.length < 2 && !feature.sketchId) {
    warnings.push('sweep surface needs a profile polyline or sketch');
  }
  if (path.length < 2) warnings.push('sweep surface path needs at least two points');
  const rails: Vec3[][] = [];
  for (const rail of (Array.isArray(feature.rails) ? feature.rails : []).slice(0, 2)) {
    const clean = cleanPolyline(rail);
    if (clean.length < 2) warnings.push('rail with fewer than two points dropped');
    else rails.push(clean);
  }
  if (Array.isArray(feature.rails) && feature.rails.length > 2) {
    warnings.push('only the first two rails pin the profile');
  }
  return {
    profile,
    path,
    rails,
    orientation: feature.orientation === 'fixed' ? 'fixed' : 'tangent',
    sections: sweepSections(profile, path, rails),
    warnings,
  };
}
