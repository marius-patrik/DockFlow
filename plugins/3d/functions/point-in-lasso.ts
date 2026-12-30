import type { Vec3 } from './scene-types';

/** Lasso region test: project the point and polygon onto the plane
 * perpendicular to normal, then even-odd point-in-polygon. */
export function pointInLasso(point: Vec3, polygon: Vec3[], normal: Vec3): boolean {
  if (polygon.length < 3) return false;
  const length = Math.hypot(...normal) || 1;
  const n = normal.map((v) => v / length) as Vec3;
  const helper: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const uRaw: Vec3 = [
    n[1] * helper[2] - n[2] * helper[1],
    n[2] * helper[0] - n[0] * helper[2],
    n[0] * helper[1] - n[1] * helper[0],
  ];
  const uLength = Math.hypot(...uRaw) || 1;
  const u = uRaw.map((v) => v / uLength) as Vec3;
  const v: Vec3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const project = (p: Vec3): [number, number] => [
    p[0] * u[0] + p[1] * u[1] + p[2] * u[2],
    p[0] * v[0] + p[1] * v[1] + p[2] * v[2],
  ];
  const [x, y] = project(point);
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = project(polygon[i] as Vec3);
    const [xj, yj] = project(polygon[j] as Vec3);
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
