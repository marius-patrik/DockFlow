import type { ShaderNodeDef } from './shader-node-catalogue-shader';
import { SHADER_NODE_CATALOGUE } from './shader-nodes';

export function shaderNodeDef(type: string): ShaderNodeDef | undefined {
  return SHADER_NODE_CATALOGUE.find((d) => d.type === type);
}
