import { clamp } from './materials-clamp';
import type { BlenderPrincipledBsdf, Vec3 } from './scene-types';

const color = (value: unknown, fallback: Vec3, max = 1): Vec3 => {
  if (!Array.isArray(value)) return [...fallback] as Vec3;
  return [0, 1, 2].map((i) => clamp(value[i], 0, max, fallback[i] as number)) as Vec3;
};

export function normalizePrincipled(value: unknown): BlenderPrincipledBsdf {
  const p = (value ?? {}) as Partial<BlenderPrincipledBsdf>;
  const d = {
    baseColor: [0.8, 0.8, 0.8] as Vec3,
    normal: [0.5, 0.5, 1] as Vec3,
    white: [1, 1, 1] as Vec3,
    black: [0, 0, 0] as Vec3,
  };
  return {
    baseColor: color(p.baseColor, d.baseColor),
    metallic: clamp(p.metallic, 0, 1, 0),
    roughness: clamp(p.roughness, 0, 1, 0.5),
    ior: clamp(p.ior, 1, 10, 1.5),
    alpha: clamp(p.alpha, 0, 1, 1),
    normal: color(p.normal, d.normal),
    weight: clamp(p.weight, 0, 1, 1),
    diffuseRoughness: clamp(p.diffuseRoughness, 0, 1, 0),
    subsurfaceWeight: clamp(p.subsurfaceWeight, 0, 1, 0),
    subsurfaceRadius: color(p.subsurfaceRadius, [1, 0.2, 0.1], 100),
    subsurfaceScale: clamp(p.subsurfaceScale, 0, 100, 0.05),
    subsurfaceAnisotropy: clamp(p.subsurfaceAnisotropy, -1, 1, 0),
    subsurfaceIor: clamp(p.subsurfaceIor, 1, 10, 1.4),
    specularIorLevel: clamp(p.specularIorLevel, 0, 1, 0.5),
    specularTint: color(p.specularTint, d.white),
    anisotropic: clamp(p.anisotropic, 0, 1, 0),
    anisotropicRotation: clamp(p.anisotropicRotation, 0, 1, 0),
    transmissionWeight: clamp(p.transmissionWeight, 0, 1, 0),
    coatWeight: clamp(p.coatWeight, 0, 1, 0),
    coatRoughness: clamp(p.coatRoughness, 0, 1, 0.03),
    coatIor: clamp(p.coatIor, 1, 10, 1.5),
    coatTint: color(p.coatTint, d.white),
    coatNormal: color(p.coatNormal, d.normal),
    sheenWeight: clamp(p.sheenWeight, 0, 1, 0),
    sheenRoughness: clamp(p.sheenRoughness, 0, 1, 0.5),
    sheenTint: color(p.sheenTint, d.white),
    emissionColor: color(p.emissionColor, d.black),
    emissionStrength: clamp(p.emissionStrength, 0, 100000, 1),
    thinFilmThickness: clamp(p.thinFilmThickness, 0, 100000, 0),
    thinFilmIor: clamp(p.thinFilmIor, 1, 10, 1.33),
  };
}
