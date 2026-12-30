import type { ShaderSocketDef } from './shader-node-catalogue-shader';

export const f = (name: string, d = 0): ShaderSocketDef => ({ name, type: 'float', default: d });
