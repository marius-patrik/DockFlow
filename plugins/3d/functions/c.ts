import type { Vec3 } from './scene-types';
import type { ShaderSocketDef } from './shader-node-catalogue-shader';

export const c = (name: string, d: Vec3 = [0.8, 0.8, 0.8]): ShaderSocketDef => ({
  name,
  type: 'color',
  default: d,
});
