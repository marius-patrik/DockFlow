import type { Vec } from './model';

/** Bilinear map of unit-square plane coords (u,v) into a quad. */
export function planePoint(quad: [Vec, Vec, Vec, Vec], u: number, v: number): Vec {
  const [bl, br, tr, tl] = quad;
  const bottom = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
  const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
  return { x: bottom.x + (top.x - bottom.x) * v, y: bottom.y + (top.y - bottom.y) * v };
}
