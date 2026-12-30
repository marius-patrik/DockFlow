import type { BlenderUvMap } from '../scene-types';

export function islandBounds(map: BlenderUvMap, island: number[]) {
  let minU = Infinity;
  let minV = Infinity;
  let maxU = -Infinity;
  let maxV = -Infinity;
  for (const face of island)
    for (const [u, v] of map.uvs[face] ?? []) {
      minU = Math.min(minU, u);
      minV = Math.min(minV, v);
      maxU = Math.max(maxU, u);
      maxV = Math.max(maxV, v);
    }
  if (!Number.isFinite(minU)) return { minU: 0, minV: 0, maxU: 0, maxV: 0, width: 0, height: 0 };
  return { minU, minV, maxU, maxV, width: maxU - minU, height: maxV - minV };
}
