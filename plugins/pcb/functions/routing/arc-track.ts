import type { Track } from '../board';
import type { Point } from './routing-types';
import { tracksFromPath } from './tracks-from-path';

/** Arc track as polyline segments (RF bend), with true arc length. */
export function arcTrack(
  center: Point,
  radiusMm: number,
  startAngleDeg: number,
  endAngleDeg: number,
  width: number,
  layer: string,
  netId: number,
): { tracks: Track[]; lengthMm: number } {
  const sweep = ((endAngleDeg - startAngleDeg) * Math.PI) / 180;
  const steps = Math.max(4, Math.ceil(Math.abs(sweep) / (Math.PI / 36)));
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = ((startAngleDeg + ((endAngleDeg - startAngleDeg) * i) / steps) * Math.PI) / 180;
    points.push([center[0] + Math.cos(angle) * radiusMm, center[1] + Math.sin(angle) * radiusMm]);
  }
  return {
    tracks: tracksFromPath(points, width, layer, netId),
    lengthMm: Math.abs(sweep) * radiusMm,
  };
}
