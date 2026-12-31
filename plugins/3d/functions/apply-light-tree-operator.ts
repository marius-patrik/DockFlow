import { applyShaderNodeOperator } from './apply-shader-node-operator';
import { defaultLightTree } from './default-light-tree';
import { evaluateLight } from './evaluate-light';
import { normalizeShaderTree } from './normalize-shader-tree';
import { normalizeWorlds } from './normalize-worlds';
import type { BlenderObject, BlenderSceneDocument } from './scene-types';
import type { ShaderNodeOperator, ShaderNodeOperatorOptions } from './shader-nodes';
import type { LightEvaluation } from './worlds';

/** Light tree edits (graph operators + reset) in place. */
export function applyLightTreeOperator(
  document: BlenderSceneDocument,
  object: BlenderObject,
  operator: ShaderNodeOperator | 'resetTree' | 'setUseNodes',
  options: ShaderNodeOperatorOptions & { useNodes?: boolean | undefined } = {},
): LightEvaluation {
  const light = object.light;
  if (!light) throw new Error('Object is not a light');
  normalizeWorlds(document);
  if (operator === 'setUseNodes') {
    light.useNodes = options.useNodes === true;
    if (light.useNodes && !light.nodeTree) light.nodeTree = defaultLightTree(light.color);
  } else if (operator === 'resetTree' || operator === 'reset') {
    light.nodeTree = defaultLightTree(light.color);
    light.useNodes = true;
  } else {
    applyShaderNodeOperator(
      light,
      operator,
      {
        ...options,
        defaultTree: defaultLightTree(light.color),
      },
      document.nodeGroups ?? [],
    );
    light.useNodes = true;
  }
  if (light.nodeTree)
    light.nodeTree = normalizeShaderTree(light.nodeTree, document.nodeGroups ?? []);
  return evaluateLight(document, object);
}
