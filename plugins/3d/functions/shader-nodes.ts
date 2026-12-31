import type {
  BlenderShaderLink,
  BlenderShaderNodeTree,
  BlenderSocketValue,
  Vec3,
} from './scene-types';
import { SHADER_NODE_CATALOGUE_SHADER, type ShaderNodeDef } from './shader-node-catalogue-shader';
import { SHADER_NODE_CATALOGUE_UTILITY } from './shader-node-catalogue-utility';

export type { ShaderNodeDef } from './shader-node-catalogue-shader';

export const SHADER_NODE_CATALOGUE: ShaderNodeDef[] = [
  ...SHADER_NODE_CATALOGUE_SHADER,
  ...SHADER_NODE_CATALOGUE_UTILITY,
];

export type ShaderNodeOperator =
  | 'add'
  | 'remove'
  | 'duplicate'
  | 'toggleMute'
  | 'link'
  | 'unlink'
  | 'setInput'
  | 'setProp'
  | 'setStops'
  | 'move'
  | 'rename'
  | 'autoLayout'
  | 'reset';

export interface ShaderNodeOperatorOptions {
  /** Internal: tree seeded on reset / first edit for world + light
   * holders (materials seed from Principled instead). */
  defaultTree?: BlenderShaderNodeTree | undefined;
  nodeId?: string | undefined;
  nodeType?: string | undefined;
  groupId?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  name?: string | undefined;
  socket?: string | undefined;
  value?: BlenderSocketValue | undefined;
  prop?: string | undefined;
  propValue?: string | number | boolean | undefined;
  stops?: Array<{ position: number; color: Vec3 }> | undefined;
  link?: Omit<BlenderShaderLink, 'id'> | undefined;
  linkId?: string | undefined;
}
export { applyShaderNodeOperator } from './apply-shader-node-operator';
export { createShaderNode } from './create-shader-node';
export { defaultShaderTree } from './default-shader-tree';
export { normalizeShaderTree } from './normalize-shader-tree';
export { searchShaderNodes } from './search-shader-nodes';
export { shaderNodeDefFor } from './shader-node-def-for';
export { socketsCompatible } from './sockets-compatible';
export { validateShaderLink } from './validate-shader-link';
