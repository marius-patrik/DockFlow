import type { Ring } from '@dockflow/plugin-vector/functions/illustrator/pathfinder';
import type { Point } from './zones';

/** Hatched-fill line segments clipped to the filled rings (even-odd). */
export function hatchLines(
  rings: Ring[],
  gap: number,
  orientationDeg: number,
): Array<[Point, Point]> {
  if (!rings.length || gap <= 0) return [];
  const angle = (orientationDeg * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotate = ([x, y]: Point): Point => [x * cos + y * sin, -x * sin + y * cos];
  const unrotate = ([x, y]: Point): Point => [x * cos - y * sin, x * sin + y * cos];
  const rotated = rings.map((ring) => ring.map(rotate));
  const ys = rotated.flatMap((ring) => ring.map(([, y]) => y));
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const segments: Array<[Point, Point]> = [];
  for (let y = Math.ceil(minY / gap) * gap; y <= maxY; y += gap) {
    const crossings: number[] = [];
    for (const ring of rotated) {
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1] = ring[i] as Point;
        const [x2, y2] = ring[(i + 1) % ring.length] as Point;
        if (y1 > y !== y2 > y) crossings.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      segments.push([
        unrotate([crossings[i] as number, y]),
        unrotate([crossings[i + 1] as number, y]),
      ]);
    }
  }
  return segments;
}
