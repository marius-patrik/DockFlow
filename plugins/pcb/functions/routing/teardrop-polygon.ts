import type { Point } from './routing-types';

/** Teardrop polygon where a track meets a pad/via (fillet toward the track). */
export function teardropPolygon(
  center: Point,
  padRadiusMm: number,
  trackDirection: Point,
  lengthMm: number,
): Point[] {
  const norm = Math.hypot(trackDirection[0], trackDirection[1]) || 1;
  const unit: Point = [trackDirection[0] / norm, trackDirection[1] / norm];
  const normal: Point = [-unit[1], unit[0]];
  const tip: Point = [
    center[0] + unit[0] * (padRadiusMm + lengthMm),
    center[1] + unit[1] * (padRadiusMm + lengthMm),
  ];
  const points: Point[] = [tip];
  for (let i = 0; i <= 8; i++) {
    const angle = Math.PI * (0.5 + i / 8); // around the far side of the pad
    const local: Point = [Math.cos(angle), Math.sin(angle)];
    points.push([
      center[0] + (unit[0] * local[0] + normal[0] * local[1]) * padRadiusMm,
      center[1] + (unit[1] * local[0] + normal[1] * local[1]) * padRadiusMm,
    ]);
  }
  return points;
}
