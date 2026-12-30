import type { Distortion, Point } from './tracking';

/** Brown–Conrady distortion of a normalised point about the centre. */
export function distortPoint(p: Point, d: Distortion, centre: Point = { x: 0.5, y: 0.5 }): Point {
  const x = p.x - centre.x;
  const y = p.y - centre.y;
  const r2 = x * x + y * y;
  const radial = 1 + d.k1 * r2 + d.k2 * r2 * r2 + d.k3 * r2 * r2 * r2;
  return {
    x: centre.x + x * radial + 2 * d.p1 * x * y + d.p2 * (r2 + 2 * x * x),
    y: centre.y + y * radial + d.p1 * (r2 + 2 * y * y) + 2 * d.p2 * x * y,
  };
}
