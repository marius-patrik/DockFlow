import type { BlenderCompositorNode } from '../scene-types';

export const param = (node: BlenderCompositorNode, name: string, fallback: number): number =>
  typeof node.params[name] === 'number' ? node.params[name] : fallback;
