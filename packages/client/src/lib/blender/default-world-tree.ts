import { createShaderNode } from './create-shader-node';
import type { BlenderShaderNodeTree, BlenderWorld, Vec3 } from './scene-types';

/** Default world tree: Background (seeded from colour/strength)
 * into World Output. */
export function defaultWorldTree(world: Pick<BlenderWorld, 'color' | 'strength'>) {
  const background = createShaderNode('background', 0, 0, 'node:background');
  background.inputs = { Color: [...world.color] as Vec3, Strength: world.strength };
  const output = createShaderNode('worldOutput', 320, 0, 'node:world-output');
  return {
    nodes: [background, output],
    links: [
      {
        id: 'link:world-surface',
        fromNode: background.id,
        fromSocket: 'Background',
        toNode: output.id,
        toSocket: 'Surface',
      },
    ],
  } satisfies BlenderShaderNodeTree;
}
