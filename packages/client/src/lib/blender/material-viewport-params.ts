import { linearToHex } from './linear-to-hex';
import type { BlenderMaterial, Vec3 } from './scene-types';

/** three.js MeshPhysicalMaterial parameters for the viewport. */
export function materialViewportParams(material: BlenderMaterial) {
  const p = material.principled;
  return {
    color: linearToHex(p.baseColor),
    metalness: p.metallic,
    roughness: p.roughness,
    ior: p.ior,
    alpha: p.alpha,
    transmission: p.transmissionWeight,
    thickness: p.subsurfaceWeight > 0 ? p.subsurfaceScale * 10 : 0,
    attenuationColor: linearToHex(p.subsurfaceRadius.map((v) => Math.min(1, v)) as Vec3),
    specularIntensity: p.specularIorLevel * 2,
    specularColor: linearToHex(p.specularTint),
    clearcoat: p.coatWeight,
    clearcoatRoughness: p.coatRoughness,
    sheen: p.sheenWeight,
    sheenRoughness: p.sheenRoughness,
    sheenColor: linearToHex(p.sheenTint),
    emissive: linearToHex(p.emissionColor),
    emissiveIntensity: p.emissionStrength,
    iridescence: p.thinFilmThickness > 0 ? 1 : 0,
    iridescenceIOR: p.thinFilmIor,
    iridescenceThicknessRange: [
      Math.max(0, p.thinFilmThickness - 50),
      p.thinFilmThickness + 50,
    ] as [number, number],
    anisotropy: p.anisotropic,
    anisotropyRotation: p.anisotropicRotation * Math.PI * 2,
    transparent: material.blendMode !== 'opaque' || p.alpha < 1 || p.transmissionWeight > 0,
    alphaTest: material.blendMode === 'alphaClip' ? 0.5 : 0,
    side: material.backfaceCulling ? ('front' as const) : ('double' as const),
  };
}
