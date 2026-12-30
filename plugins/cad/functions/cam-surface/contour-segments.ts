import type { CamSurfaceModel, Pt } from './cam-surface-model';
import { pointInPolygon } from './point-in-polygon';

/** Marching-squares contour segments of the surface at `level`. */
export function contourSegments(
  surface: CamSurfaceModel,
  polygon: Pt[],
  level: number,
  cell: number,
): Array<[Pt, Pt]> {
  const b = surface.bounds;
  const segments: Array<[Pt, Pt]> = [];
  const nx = Math.max(2, Math.min(160, Math.ceil((b.maxX - b.minX) / cell)));
  const ny = Math.max(2, Math.min(160, Math.ceil((b.maxY - b.minY) / cell)));
  const dx = (b.maxX - b.minX) / nx;
  const dy = (b.maxY - b.minY) / ny;
  const value = (i: number, j: number) => surface.height(b.minX + i * dx, b.minY + j * dy) - level;
  const interp = (p: Pt, q: Pt, vp: number, vq: number): Pt => {
    const t = vp / (vp - vq || 1e-9);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const corners: Pt[] = [
        [b.minX + i * dx, b.minY + j * dy],
        [b.minX + (i + 1) * dx, b.minY + j * dy],
        [b.minX + (i + 1) * dx, b.minY + (j + 1) * dy],
        [b.minX + i * dx, b.minY + (j + 1) * dy],
      ];
      const values = [value(i, j), value(i + 1, j), value(i + 1, j + 1), value(i, j + 1)];
      const crossings: Pt[] = [];
      for (let e = 0; e < 4; e++) {
        const next = (e + 1) % 4;
        if (values[e] === 0 || (values[e] ?? 0) * (values[next] ?? 0) < 0)
          crossings.push(interp(corners[e]!, corners[next]!, values[e] ?? 0, values[next] ?? 0));
      }
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const mid: Pt = [
          ((crossings[k]?.[0] ?? 0) + (crossings[k + 1]?.[0] ?? 0)) / 2,
          ((crossings[k]?.[1] ?? 0) + (crossings[k + 1]?.[1] ?? 0)) / 2,
        ];
        if (pointInPolygon(mid[0], mid[1], polygon))
          segments.push([crossings[k]!, crossings[k + 1]!]);
      }
    }
  return segments;
}
