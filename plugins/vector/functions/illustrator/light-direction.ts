import type { ThreeDParams } from './model';
import type { Vec3 } from './three-d';
import { norm3 } from './three-d-norm3';

/** Directional light vector (pointing from the surface to the light). */
export function lightDirection(params: ThreeDParams): Vec3 {
  const az = (params.lightingAngle * Math.PI) / 180;
  const el = (params.lightingElevation * Math.PI) / 180;
  return norm3({
    x: Math.cos(el) * Math.sin(az),
    y: -Math.sin(el),
    z: Math.cos(el) * Math.cos(az),
  });
}
