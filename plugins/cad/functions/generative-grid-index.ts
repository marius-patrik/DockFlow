import type { GridIndex, Vec3 } from './generative';

export function gridIndex(centres: number[], size: Vec3): GridIndex {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  for (let i = 0; i < centres.length; i += 3)
    for (let a = 0; a < 3; a++) min[a] = Math.min(min[a] ?? 0, centres[i + a] ?? 0);
  const coords: Array<[number, number, number]> = [];
  const byCoord = new Map<string, number>();
  const counts: [number, number, number] = [0, 0, 0];
  for (let i = 0, e = 0; i < centres.length; i += 3, e++) {
    const coord = [0, 1, 2].map((a) =>
      Math.max(
        0,
        Math.round(((centres[i + a] ?? 0) - (min[a] ?? 0)) / Math.max(size[a] ?? 0, 1e-9)),
      ),
    ) as [number, number, number];
    coords.push(coord);
    byCoord.set(coord.join(','), e);
    for (let a = 0; a < 3; a++) counts[a] = Math.max(counts[a] ?? 0, (coord[a] ?? 0) + 1);
  }
  return { coords, byCoord, counts };
}
