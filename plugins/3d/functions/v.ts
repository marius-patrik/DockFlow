import type { Vec3 } from './scene-types';
import type { ShaderSocketDef } from './shader-node-catalogue-shader';

export const v = (name: string, d: Vec3 = [0, 0, 0]): ShaderSocketDef => ({
  name,
  type: 'vector',
  default: d,
});
