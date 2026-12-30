import { createShaderNode } from './create-shader-node';
import { hexToLinear } from './hex-to-linear';
import type { BlenderShaderNodeTree } from './scene-types';

/** Default light tree: Emission (seeded from colour, strength 1 —
 * energy stays the multiplier) into Light Output. */
export function defaultLightTree(colorHex: string): BlenderShaderNodeTree {
  const emission = createShaderNode('emission', 0, 0, 'node:light-emission');
  emission.inputs = { Color: hexToLinear(colorHex), Strength: 1 };
  const output = createShaderNode('lightOutput', 320, 0, 'node:light-output');
  return {
    nodes: [emission, output],
    links: [
      {
        id: 'link:light-surface',
        fromNode: emission.id,
        fromSocket: 'BSDF',
        toNode: output.id,
        toSocket: 'Surface',
      },
    ],
  };
}
