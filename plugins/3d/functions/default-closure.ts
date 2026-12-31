import type { BlenderPrincipledBsdf } from './scene-types';
import type { ShaderClosure } from './shader-evaluate-shared';

export function defaultClosure(p: BlenderPrincipledBsdf): ShaderClosure {
  return {
    baseColor: p.baseColor,
    metallic: p.metallic,
    roughness: p.roughness,
    ior: p.ior,
    alpha: p.alpha,
    transmissionWeight: p.transmissionWeight,
    emissionColor: p.emissionColor,
    emissionStrength: p.emissionStrength,
    subsurfaceWeight: p.subsurfaceWeight,
    sheenWeight: p.sheenWeight,
    coatWeight: p.coatWeight,
    volumeColor: [0.5, 0.5, 0.5],
    volumeDensity: 0,
    weight: 1,
  };
}
