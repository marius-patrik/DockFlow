import type { Vec } from './model';

/**
 * Boundary rings of a binary mask via edge following on the pixel grid:
 * every exposed cell edge becomes a directed segment, segments chain into
 * rings. Exact for orthogonal shapes; simplification smooths the rest.
 */
export function maskBoundaryRings(mask: Uint8Array, width: number, height: number): Vec[][] {
  const edges = new Map<string, Vec[]>();
  const add = (from: Vec, to: Vec) => {
    const key = `${from.x},${from.y}`;
    const list = edges.get(key) ?? [];
    list.push(to);
    edges.set(key, list);
  };
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add({ x, y }, { x: x + 1, y });
      if (!at(x + 1, y)) add({ x: x + 1, y }, { x: x + 1, y: y + 1 });
      if (!at(x, y + 1)) add({ x: x + 1, y: y + 1 }, { x, y: y + 1 });
      if (!at(x - 1, y)) add({ x, y: y + 1 }, { x, y });
    }
  }
  const rings: Vec[][] = [];
  while (edges.size > 0) {
    const [startKey, first] = edges.entries().next().value as [string, Vec[]];
    const [sx = 0, sy = 0] = startKey.split(',').map(Number);
    const ring: Vec[] = [{ x: sx, y: sy }];
    const firstCurrent = first.pop();
    if (first.length === 0) edges.delete(startKey);
    if (!firstCurrent) continue;
    let current: Vec = firstCurrent;
    let guard = width * height * 4 + 16;
    while (!(current.x === sx && current.y === sy) && guard-- > 0) {
      ring.push(current);
      const key = `${current.x},${current.y}`;
      const nexts = edges.get(key);
      if (!nexts || nexts.length === 0) break;
      // Prefer turning right (keeps holes as separate rings).
      const prev = ring[ring.length - 2] ?? ring[0];
      if (prev === undefined) break;
      const dir = { x: Math.sign(current.x - prev.x), y: Math.sign(current.y - prev.y) };
      let pick = 0;
      let pickScore = -Infinity;
      nexts.forEach((n, i) => {
        const d = { x: Math.sign(n.x - current.x), y: Math.sign(n.y - current.y) };
        const cross = dir.x * d.y - dir.y * d.x;
        const dot = dir.x * d.x + dir.y * d.y;
        const score = cross * 2 + dot;
        if (score > pickScore) {
          pickScore = score;
          pick = i;
        }
      });
      const nextCurrent = nexts.splice(pick, 1)[0];
      if (nexts.length === 0) edges.delete(key);
      if (!nextCurrent) break;
      current = nextCurrent;
    }
    if (ring.length >= 4) rings.push(ring);
  }
  return rings;
}
