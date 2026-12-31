import { asVector } from './as-vector';
import { defaultClosure } from './default-closure';
import { expandShaderTree } from './node-groups';
import { normalizePrincipled } from './normalize-principled';
import { normalizeShaderTree } from './normalize-shader-tree';
import { normalize3 } from './normalize3';
import type {
  BlenderImage,
  BlenderNodeGroup,
  BlenderPrincipledBsdf,
  BlenderShaderNodeTree,
} from './scene-types';
import { inputValue } from './shader-evaluate-input-value';
import type { Context, ShaderClosure, ShaderSample } from './shader-evaluate-shared';

/** Evaluates any shader tree (material/world/light, slice 26) at a
 * sample: expands node groups, reads the named output node's
 * Surface/Volume closures. Principled defaults seed closures that
 * do not set every field. */
export function evaluateNodeTree(
  treeInput: BlenderShaderNodeTree | undefined,
  outputType: string,
  sample: ShaderSample = {},
  images: BlenderImage[] = [],
  groups: BlenderNodeGroup[] = [],
  principledInput?: BlenderPrincipledBsdf,
): { closure: ShaderClosure; displacement: number; nodeCount: number; linkCount: number } {
  const principled = normalizePrincipled(principledInput);
  const tree = treeInput
    ? expandShaderTree(normalizeShaderTree(treeInput, groups), groups)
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
  const output = tree.nodes.find((n) => n.type === outputType);
  let closure = defaultClosure(principled);
  let displacement = 0;
  if (output) {
    const surface = inputValue(ctx, output, 'Surface');
    if (surface?.kind === 'shader') closure = surface.value;
    const volume = inputValue(ctx, output, 'Volume');
    if (volume?.kind === 'shader') {
      closure = {
        ...closure,
        volumeColor: volume.value.volumeColor,
        volumeDensity: volume.value.volumeDensity,
        emissionColor:
          closure.emissionStrength > 0 ? closure.emissionColor : volume.value.emissionColor,
        emissionStrength: Math.max(closure.emissionStrength, volume.value.emissionStrength),
      };
    }
    const disp = inputValue(ctx, output, 'Displacement');
    if (disp) displacement = asVector(disp, [0, 0, 0])[2];
  }
  return { closure, displacement, nodeCount: tree.nodes.length, linkCount: tree.links.length };
}
