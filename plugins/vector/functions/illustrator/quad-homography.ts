import type { Vec } from './model';

/** Homography mapping unit square corners to a quad (TL,TR,BR,BL). */
export function quadHomography(quad: [Vec, Vec, Vec, Vec]): (p: Vec) => Vec {
  const [tl, tr, br, bl] = quad;
  const dx1 = tr.x - br.x;
  const dx2 = bl.x - br.x;
  const dx3 = tl.x - tr.x + br.x - bl.x;
  const dy1 = tr.y - br.y;
  const dy2 = bl.y - br.y;
  const dy3 = tl.y - tr.y + br.y - bl.y;
  const det = dx1 * dy2 - dx2 * dy1;
  let g = 0;
  let h = 0;
  if (Math.abs(det) > 1e-12 && (Math.abs(dx3) > 1e-12 || Math.abs(dy3) > 1e-12)) {
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = tr.x - tl.x + g * tr.x;
  const b = bl.x - tl.x + h * bl.x;
  const c = tl.x;
  const d = tr.y - tl.y + g * tr.y;
  const e = bl.y - tl.y + h * bl.y;
  const f = tl.y;
  return (p) => {
    const w = g * p.x + h * p.y + 1;
    return { x: (a * p.x + b * p.y + c) / w, y: (d * p.x + e * p.y + f) / w };
  };
}
