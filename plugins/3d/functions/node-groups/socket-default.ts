import type { BlenderSocketType, BlenderSocketValue, Vec3 } from '../scene-types';
import { clampNum } from './clamp-num';

export function socketDefault(
  value: unknown,
  type: BlenderSocketType,
): BlenderSocketValue | undefined {
  if (type === 'shader') return undefined;
  if (type === 'float') return clampNum(value, -1e6, 1e6, 0);
  const fallback: Vec3 = type === 'color' ? [0.8, 0.8, 0.8] : [0, 0, 0];
  if (!Array.isArray(value)) return [...fallback] as Vec3;
  return [0, 1, 2].map((i) => clampNum(value[i], -1e6, 1e6, fallback[i] as number)) as Vec3;
}
