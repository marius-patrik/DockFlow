import { nextNodeCounter } from './next-node-counter';
import { normalizeShaderNode } from './normalize-shader-node';
import type { BlenderShaderNode } from './scene-types';
import { shaderNodeDef } from './shader-node-def';

export function createShaderNode(type: string, x = 0, y = 0, id?: string): BlenderShaderNode {
  const def = shaderNodeDef(type);
  if (!def) throw new Error(`Unknown shader node type ${type}`);
  const nodeCounter = nextNodeCounter();
  const node = normalizeShaderNode(
    { id: id ?? `node:${type}:${Date.now().toString(36)}:${nodeCounter}`, type, x, y },
    nodeCounter,
  ) as BlenderShaderNode;
  if (type === 'colorRamp')
    node.stops = [
      { position: 0, color: [0, 0, 0] },
      { position: 1, color: [1, 1, 1] },
    ];
  return node;
}
