import type { BlenderSocketValue, Vec3 } from './scene-types';
import type { ShaderSocketDef } from './shader-node-catalogue-shader';
import { clampNum } from './shader-nodes-clamp-num';

export function socketValue(value: unknown, def: ShaderSocketDef): BlenderSocketValue {
  if (def.type === 'float') {
    const ranged = def as ShaderSocketDef & { min?: number; max?: number };
    return clampNum(value, ranged.min ?? -1e6, ranged.max ?? 1e6, (def.default as number) ?? 0);
  }
  const d = (def.default as Vec3) ?? [0, 0, 0];
  if (!Array.isArray(value)) return [...d] as Vec3;
  return [0, 1, 2].map((i) => clampNum(value[i], -1e6, 1e6, d[i] as number)) as Vec3;
}
