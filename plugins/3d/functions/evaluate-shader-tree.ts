import { asVector } from './as-vector';
import { clamp } from './clamp';
import { defaultClosure } from './default-closure';
import { expandShaderTree } from './node-groups';
import { normalizePrincipled } from './normalize-principled';
import { normalizeShaderTree } from './normalize-shader-tree';
import { normalize3 } from './normalize3';
import type { BlenderImage, BlenderMaterial, BlenderNodeGroup } from './scene-types';
import { inputValue } from './shader-evaluate-input-value';
import type { Context, ShaderEvaluation, ShaderSample } from './shader-evaluate-shared';

export function evaluateShaderTree(
  material: BlenderMaterial,
  sample: ShaderSample = {},
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
): ShaderEvaluation {
  const principled = normalizePrincipled(material.principled);
  const tree = material.nodeTree
    ? expandShaderTree(normalizeShaderTree(material.nodeTree, groups), groups)
    : { nodes: [], links: [] };
  const ctx: Context = {
    images,
    tree,
    principled,
    cache: new Map(),
    visiting: new Set(),
    sample: {
      uv: sample.uv ?? [0.5, 0.5],
      position: sample.position ?? [0, 0, 0],
      normal: normalize3(sample.normal ?? [0, 0, 1]),
      view: normalize3(sample.view ?? [0, 0, 1]),
      vertexColor: sample.vertexColor ?? [1, 1, 1],
      objectColor: sample.objectColor ?? [1, 1, 1],
      attributes: sample.attributes ?? {},
      time: sample.time ?? 0,
      distance: sample.distance ?? 1,
      rayType: sample.rayType ?? 'camera',
      rayLength: sample.rayLength ?? 0,
      rayDepth: sample.rayDepth ?? 0,
      diffuseDepth: sample.diffuseDepth ?? 0,
      glossyDepth: sample.glossyDepth ?? 0,
      transparentDepth: sample.transparentDepth ?? 0,
      transmissionDepth: sample.transmissionDepth ?? 0,
    },
  };
  const output = tree.nodes.find((n) => n.type === 'output');
  let closure = defaultClosure(principled);
  let displacement = 0;
  if (material.useNodes && output) {
    const surface = inputValue(ctx, output, 'Surface');
    if (surface?.kind === 'shader') closure = surface.value;
    const volume = inputValue(ctx, output, 'Volume');
    if (volume?.kind === 'shader') {
      closure = {
        ...closure,
        volumeColor: volume.value.volumeColor,
        volumeDensity: volume.value.volumeDensity,
      };
    }
    const disp = inputValue(ctx, output, 'Displacement');
    if (disp) displacement = asVector(disp, [0, 0, 0])[2];
  }
  const effective = normalizePrincipled({
    ...principled,
    baseColor: closure.baseColor,
    metallic: clamp(closure.metallic),
    roughness: clamp(closure.roughness),
    ior: Math.max(1, closure.ior),
    alpha: clamp(closure.alpha),
    transmissionWeight: clamp(closure.transmissionWeight),
    emissionColor: closure.emissionColor,
    emissionStrength: Math.max(0, closure.emissionStrength),
    subsurfaceWeight: clamp(closure.subsurfaceWeight),
    sheenWeight: clamp(closure.sheenWeight),
    coatWeight: clamp(closure.coatWeight),
  });
  return {
    principled: effective,
    closure,
    displacement,
    volumeDensity: closure.volumeDensity,
    volumeColor: closure.volumeColor,
    nodeCount: tree.nodes.length,
    linkCount: tree.links.length,
  };
}
