import { centroid } from './centroid';
import { edgeKey } from './edge-key';
import type { FormNet, Vec3 } from './form-types';

export function weldVertices(net: FormNet, groups: number[][]): void {
  const remap = new Map<number, number>();
  for (const group of groups) {
    const valid = group.filter((i) => i >= 0 && i < net.vertices.length);
    if (valid.length < 2) continue;
    const target = valid[0] as number;
    net.vertices[target] = centroid(valid.map((i) => net.vertices[i] as Vec3));
    for (const i of valid.slice(1)) remap.set(i, target);
  }
  if (remap.size === 0) return;
  net.faces = net.faces
    .map((face) => {
      const mapped = face.map((i) => remap.get(i) ?? i);
      return mapped.filter((value, i) => value !== mapped[(i + 1) % mapped.length]);
    })
    .filter((face) => new Set(face).size >= 3);
  net.creases = net.creases
    .map((key) => {
      const [a, b] = key.split('-').map(Number) as [number, number];
      return edgeKey(remap.get(a) ?? a, remap.get(b) ?? b);
    })
    .filter((key, i, all) => all.indexOf(key) === i && !key.endsWith(`-${key.split('-')[0]}`));
}
