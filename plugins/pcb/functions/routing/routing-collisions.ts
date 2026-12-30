import { type Board, pointSegmentDistance } from '../board';
import { obstacles } from './obstacles';
import type { Point, RoutingCollision } from './routing-types';
import { segmentSegmentDistance } from './segment-segment-distance';

/** Clearance violations a candidate path would create (highlight mode). */
export function routingCollisions(
  board: Board,
  points: Point[],
  width: number,
  layer: string,
  netId: number,
  clearanceMm: number,
): RoutingCollision[] {
  const collisions: RoutingCollision[] = [];
  for (const obstacle of obstacles(board, layer, netId)) {
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1] as Point;
      const b = points[i] as Point;
      nearest = Math.min(
        nearest,
        obstacle.segment
          ? segmentSegmentDistance(a, b, obstacle.segment[0], obstacle.segment[1])
          : pointSegmentDistance(obstacle.center[0], obstacle.center[1], a, b),
      );
    }
    const clearance = nearest - width / 2 - obstacle.radius;
    if (clearance < clearanceMm) {
      collisions.push({
        kind: obstacle.kind,
        reference: obstacle.reference,
        netId: obstacle.netId,
        clearanceMm: Math.round(clearance * 1000) / 1000,
        requiredMm: clearanceMm,
      });
    }
  }
  return collisions.sort((a, b) => a.clearanceMm - b.clearanceMm);
}
