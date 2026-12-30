import type { ShaderSocketDef } from './shader-node-catalogue-shader';

export const s = (name: string): ShaderSocketDef => ({ name, type: 'shader' });
