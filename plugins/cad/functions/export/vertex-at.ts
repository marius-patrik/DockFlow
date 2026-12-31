import type { Vec3 } from './part-01';

export function vertexAt(positions: number[], index: number): Vec3 {
  return [positions[index * 3] ?? 0, positions[index * 3 + 1] ?? 0, positions[index * 3 + 2] ?? 0];
}
