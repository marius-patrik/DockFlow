import type { BlenderUvMap, Vec2 } from '../scene-types';

export function translateIsland(map: BlenderUvMap, island: number[], du: number, dv: number) {
  for (const face of island)
    map.uvs[face] = (map.uvs[face] as Vec2[]).map(([u, v]) => [u + du, v + dv] as Vec2);
}
