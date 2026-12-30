import { normalizePrincipled } from './normalize-principled';
import type { BlenderPrincipledBsdf } from './scene-types';

/** Blender 4.x Principled BSDF defaults. */
export function defaultPrincipled(
  patch: Partial<BlenderPrincipledBsdf> = {},
): BlenderPrincipledBsdf {
  return normalizePrincipled({
    baseColor: [0.8, 0.8, 0.8],
    metallic: 0,
    roughness: 0.5,
    ior: 1.5,
    alpha: 1,
    normal: [0.5, 0.5, 1],
    weight: 1,
    diffuseRoughness: 0,
    subsurfaceWeight: 0,
    subsurfaceRadius: [1, 0.2, 0.1],
    subsurfaceScale: 0.05,
    subsurfaceAnisotropy: 0,
    subsurfaceIor: 1.4,
    specularIorLevel: 0.5,
    specularTint: [1, 1, 1],
    anisotropic: 0,
    anisotropicRotation: 0,
    transmissionWeight: 0,
    coatWeight: 0,
    coatRoughness: 0.03,
    coatIor: 1.5,
    coatTint: [1, 1, 1],
    coatNormal: [0.5, 0.5, 1],
    sheenWeight: 0,
    sheenRoughness: 0.5,
    sheenTint: [1, 1, 1],
    emissionColor: [0, 0, 0],
    emissionStrength: 1,
    thinFilmThickness: 0,
    thinFilmIor: 1.33,
    ...patch,
  });
}
