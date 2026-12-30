import { evaluateShaderTree } from './evaluate-shader-tree';
import type { BlenderImage, BlenderMaterial, BlenderNodeGroup } from './scene-types';
import type { ShaderSample } from './shader-evaluate-shared';

/** Material copy whose Principled values are the evaluated graph
 * result — viewport/preview/glTF consume this. */
export function effectiveMaterial(
  material: BlenderMaterial,
  sample: ShaderSample = {},
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
): BlenderMaterial {
  if (!material.useNodes || !material.nodeTree) return material;
  return {
    ...material,
    principled: evaluateShaderTree(material, sample, images, groups).principled,
  };
}
