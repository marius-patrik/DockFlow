import { evaluateNodeTree } from './evaluate-node-tree';
import { hexToLinear } from './hex-to-linear';
import { linearToHex } from './linear-to-hex';
import type { BlenderObject, BlenderSceneDocument } from './scene-types';
import type { ShaderSample } from './shader-evaluate';
import type { LightEvaluation } from './worlds';

/** Effective light colour/energy at a shading distance. Node
 * shading: the Light Output surface closure's emission colour is
 * the colour, its strength (Light Falloff/IES driven) multiplies
 * the light's energy. */
export function evaluateLight(
  document: BlenderSceneDocument,
  object: BlenderObject,
  sample: ShaderSample = {},
): LightEvaluation {
  const light = object.light;
  if (!light) throw new Error('Object is not a light');
  if (!light.useNodes || !light.nodeTree) {
    return {
      objectId: object.id,
      useNodes: false,
      color: light.color,
      colorLinear: hexToLinear(light.color),
      energy: light.energy,
      nodeStrength: 1,
      nodeCount: 0,
    };
  }
  const evaluated = evaluateNodeTree(
    light.nodeTree,
    'lightOutput',
    sample,
    document.images ?? [],
    document.nodeGroups ?? [],
  );
  const colorLinear = evaluated.closure.emissionColor;
  const nodeStrength = evaluated.closure.emissionStrength;
  return {
    objectId: object.id,
    useNodes: true,
    color: linearToHex(colorLinear),
    colorLinear,
    energy: light.energy * nodeStrength,
    nodeStrength,
    nodeCount: evaluated.nodeCount,
  };
}
