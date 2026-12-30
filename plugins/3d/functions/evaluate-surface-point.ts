import { bsplineBasis } from './bspline-basis';
import { direction } from './evaluate-surface-direction';
import type { BlenderSurface, BlenderSurfacePoint, Vec3 } from './scene-types';

/** Evaluate the surface at normalised parameters (0..1 per direction). */
export function evaluateSurfacePoint(surface: BlenderSurface, u: number, v: number): Vec3 {
  const du = direction(surface.pointsU, surface.orderU, surface.cyclicU, surface.endpointU);
  const dv = direction(surface.pointsV, surface.orderV, surface.cyclicV, surface.endpointV);
  const basisU = bsplineBasis(
    du.knots,
    du.degree,
    du.control.length,
    Math.min(du.start + (du.end - du.start) * u, du.end - 1e-9),
  );
  const basisV = bsplineBasis(
    dv.knots,
    dv.degree,
    dv.control.length,
    Math.min(dv.start + (dv.end - dv.start) * v, dv.end - 1e-9),
  );
  const co: Vec3 = [0, 0, 0];
  let weightSum = 0;
  dv.control.forEach((row, j) => {
    const bv = basisV[j] as number;
    if (bv === 0) return;
    du.control.forEach((col, i) => {
      const bu = basisU[i] as number;
      if (bu === 0) return;
      const cp = surface.points[row * surface.pointsU + col] as BlenderSurfacePoint;
      const w = bu * bv * Math.max(cp.weight, 1e-6);
      co[0] += cp.co[0] * w;
      co[1] += cp.co[1] * w;
      co[2] += cp.co[2] * w;
      weightSum += w;
    });
  });
  if (weightSum <= 1e-12) return (surface.points[0] as BlenderSurfacePoint).co;
  return [co[0] / weightSum, co[1] / weightSum, co[2] / weightSum];
}
