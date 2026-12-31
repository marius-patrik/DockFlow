import type { Pt } from './cam-catalogue';
import { ccw } from './ccw';
import { signedArea } from './signed-area';

/** Offset a CCW polygon by `distance` (positive = outward). Miter joins,
 * clamped; returns null when an inset collapses the polygon. */
export function offsetPolygon(pointsIn: Pt[], distance: number): Pt[] | null {
  const points = ccw(pointsIn);
  const n = points.length;
  if (n < 3) return null;
  const lines: Array<{ nx: number; ny: number; c: number }> = [];
  for (let i = 0; i < n; i++) {
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[(i + 1) % n]!;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    // Outward normal for CCW winding.
    const nx = dy / len;
    const ny = -dx / len;
    lines.push({ nx, ny, c: nx * x1 + ny * y1 + distance });
  }
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = lines[(i + n - 1) % n]!;
    const b = lines[i]!;
    const det = a.nx * b.ny - b.nx * a.ny;
    if (Math.abs(det) < 1e-9) {
      out.push([(points[i]?.[0] ?? 0) + b.nx * distance, (points[i]?.[1] ?? 0) + b.ny * distance]);
      continue;
    }
    out.push([(a.c * b.ny - b.c * a.ny) / det, (a.nx * b.c - b.nx * a.c) / det]);
  }
  if (signedArea(out) <= 1e-6) return null;
  // An inset that overshoots flips edge direction; detect via centroid test
  // on the narrowest feature: every output vertex must stay on the inner
  // side of each original edge when insetting.
  if (distance < 0) {
    for (const [px, py] of out)
      for (const line of lines)
        if (line.nx * px + line.ny * py > line.c - distance + 1e-6) return null;
  }
  return out;
}
