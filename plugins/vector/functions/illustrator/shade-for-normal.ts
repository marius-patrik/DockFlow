import { lightDirection } from './light-direction';
import type { ThreeDParams } from './model';
import type { Vec3 } from './three-d';
import { clamp } from './three-d-clamp';

/**
 * Shade for a face normal: ambient floor + diffuse term scaled by
 * lighting intensity, softened by roughness; plastic/metalness add a
 * specular lift facing the viewer. Surface modes short-circuit.
 */
export function shadeForNormal(normal: Vec3, params: ThreeDParams): number {
  if (params.surface === 'no-shading' || params.surface === 'wireframe') return 1;
  const light = lightDirection(params);
  const diffuse = Math.max(0, normal.x * light.x + normal.y * light.y + normal.z * light.z);
  const intensity = params.lightingIntensity / 100;
  const rough = params.materialRoughness / 100;
  let shade = 0.28 + 0.72 * diffuse ** (1.6 - rough) * intensity;
  if (params.surface === 'plastic' || params.materialMetalness > 0) {
    const spec = Math.max(0, normal.z) ** 8;
    shade += spec * (params.surface === 'plastic' ? 0.35 : params.materialMetalness / 250);
  }
  return clamp(shade, 0.08, 1.6);
}
