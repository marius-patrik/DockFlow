import type { CadVec3 } from './viewport-types';

/** Curvature comb: samples along a polyline with curvature-scaled teeth. */
export function curvatureComb(
  points: CadVec3[],
  scale = 1,
): Array<{ point: CadVec3; tooth: CadVec3; curvature: number }> {
  return points.map((point, i) => {
    const prev = points[Math.max(0, i - 1)] as CadVec3;
    const next = points[Math.min(points.length - 1, i + 1)] as CadVec3;
    const second: CadVec3 = [
      prev[0] - 2 * point[0] + next[0],
      prev[1] - 2 * point[1] + next[1],
      prev[2] - 2 * point[2] + next[2],
    ];
    const curvature = Math.hypot(...second);
    return {
      point: [...point],
      tooth: [second[0] * scale, second[1] * scale, second[2] * scale],
      curvature,
    };
  });
}
