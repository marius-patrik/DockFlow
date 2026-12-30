import type { BlenderMaterial } from './scene-types';

/** glTF 2.0 material: core PBR + KHR extensions where Principled
 * inputs map, full input set preserved in extras. */
export function materialToGltf(material: BlenderMaterial) {
  const p = material.principled;
  const extensions: Record<string, unknown> = {};
  if (p.transmissionWeight > 0) {
    extensions.KHR_materials_transmission = { transmissionFactor: p.transmissionWeight };
  }
  if (p.ior !== 1.5) extensions.KHR_materials_ior = { ior: p.ior };
  if (p.coatWeight > 0) {
    extensions.KHR_materials_clearcoat = {
      clearcoatFactor: p.coatWeight,
      clearcoatRoughnessFactor: p.coatRoughness,
    };
  }
  if (p.sheenWeight > 0) {
    extensions.KHR_materials_sheen = {
      sheenColorFactor: p.sheenTint.map((v) => v * p.sheenWeight),
      sheenRoughnessFactor: p.sheenRoughness,
    };
  }
  if (p.specularIorLevel !== 0.5 || p.specularTint.some((v) => v !== 1)) {
    extensions.KHR_materials_specular = {
      specularFactor: p.specularIorLevel * 2,
      specularColorFactor: p.specularTint,
    };
  }
  if (p.thinFilmThickness > 0) {
    extensions.KHR_materials_iridescence = {
      iridescenceFactor: 1,
      iridescenceIor: p.thinFilmIor,
      iridescenceThicknessMinimum: Math.max(0, p.thinFilmThickness - 50),
      iridescenceThicknessMaximum: p.thinFilmThickness + 50,
    };
  }
  return {
    name: material.name,
    pbrMetallicRoughness: {
      baseColorFactor: [...p.baseColor, p.alpha],
      metallicFactor: p.metallic,
      roughnessFactor: p.roughness,
    },
    emissiveFactor: p.emissionColor.map((v) => Math.min(1, v * p.emissionStrength)),
    alphaMode:
      material.blendMode === 'alphaClip'
        ? 'MASK'
        : material.blendMode === 'opaque' && p.alpha >= 1
          ? 'OPAQUE'
          : 'BLEND',
    ...(material.blendMode === 'alphaClip' ? { alphaCutoff: 0.5 } : {}),
    doubleSided: !material.backfaceCulling,
    ...(Object.keys(extensions).length ? { extensions } : {}),
    extras: {
      dockflowMaterial: {
        id: material.id,
        principled: p,
        blendMode: material.blendMode,
        shadowMode: material.shadowMode,
        passIndex: material.passIndex,
        displacementMethod: material.displacementMethod,
      },
    },
  };
}
