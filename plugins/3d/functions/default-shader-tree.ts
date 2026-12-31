import { createShaderNode } from './create-shader-node';
import type { BlenderMaterial, BlenderShaderNodeTree } from './scene-types';

/** Default tree for a material: Principled (seeded from the
 * material's Principled values) into Material Output. */
export function defaultShaderTree(material: BlenderMaterial): BlenderShaderNodeTree {
  const p = material.principled;
  const principled = createShaderNode('principled', 0, 0, 'node:principled');
  principled.inputs = {
    ...principled.inputs,
    'Base Color': p.baseColor,
    Metallic: p.metallic,
    Roughness: p.roughness,
    IOR: p.ior,
    Alpha: p.alpha,
    Normal: p.normal,
    Weight: p.weight,
    'Diffuse Roughness': p.diffuseRoughness,
    'Subsurface Weight': p.subsurfaceWeight,
    'Subsurface Radius': p.subsurfaceRadius,
    'Subsurface Scale': p.subsurfaceScale,
    'Specular IOR Level': p.specularIorLevel,
    'Specular Tint': p.specularTint,
    Anisotropic: p.anisotropic,
    'Anisotropic Rotation': p.anisotropicRotation,
    'Transmission Weight': p.transmissionWeight,
    'Coat Weight': p.coatWeight,
    'Coat Roughness': p.coatRoughness,
    'Coat IOR': p.coatIor,
    'Coat Tint': p.coatTint,
    'Sheen Weight': p.sheenWeight,
    'Sheen Roughness': p.sheenRoughness,
    'Sheen Tint': p.sheenTint,
    'Emission Color': p.emissionColor,
    'Emission Strength': p.emissionStrength,
    'Thin Film Thickness': p.thinFilmThickness,
    'Thin Film IOR': p.thinFilmIor,
  };
  const output = createShaderNode('output', 320, 0, 'node:output');
  return {
    nodes: [principled, output],
    links: [
      {
        id: 'link:surface',
        fromNode: principled.id,
        fromSocket: 'BSDF',
        toNode: output.id,
        toSocket: 'Surface',
      },
    ],
  };
}
