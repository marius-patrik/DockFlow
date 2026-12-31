import type { Ring } from './pathfinder';

export function fromClipperPaths(paths: {
  size(): number;
  get(i: number): { size(): number; get(j: number): { x: number; y: number } };
}): Ring[] {
  const rings: Ring[] = [];
  for (let i = 0; i < paths.size(); i++) {
    const path = paths.get(i);
    const ring: Ring = [];
    for (let j = 0; j < path.size(); j++) {
      const p = path.get(j);
      ring.push([p.x, p.y]);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}
