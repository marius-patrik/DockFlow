import type { Vec } from './solve-sketch';

/** Circumcentre of an arc's three points; falls back to the mid point. */
export function arcCenter(p1: Vec, pm: Vec, p2: Vec): Vec {
  const d = 2 * (p1[0] * (pm[1] - p2[1]) + pm[0] * (p2[1] - p1[1]) + p2[0] * (p1[1] - pm[1]));
  if (Math.abs(d) < 1e-12) return pm;
  const s1 = p1[0] ** 2 + p1[1] ** 2;
  const sm = pm[0] ** 2 + pm[1] ** 2;
  const s2 = p2[0] ** 2 + p2[1] ** 2;
  return [
    (s1 * (pm[1] - p2[1]) + sm * (p2[1] - p1[1]) + s2 * (p1[1] - pm[1])) / d,
    (s1 * (p2[0] - pm[0]) + sm * (p1[0] - p2[0]) + s2 * (pm[0] - p1[0])) / d,
  ];
}
