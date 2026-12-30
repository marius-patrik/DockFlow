import type { BlenderUvMap, Vec2 } from '../scene-types';

export function faceAreaUv(map: BlenderUvMap, face: number): number {
  const uvs = map.uvs[face] as Vec2[];
  let area = 0;
  for (let i = 0; i < uvs.length; i++) {
    const [x1, y1] = uvs[i] as Vec2;
    const [x2, y2] = uvs[(i + 1) % uvs.length] as Vec2;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}
