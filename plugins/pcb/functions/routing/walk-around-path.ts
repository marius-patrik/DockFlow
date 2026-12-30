import { type Board, pointSegmentDistance } from '../board';
import { obstacles } from './obstacles';
import { pathLength } from './path-length';
import { routePath } from './route-path';
import { routingCollisions } from './routing-collisions';
import type { Point } from './routing-types';
import { segmentSegmentDistance } from './segment-segment-distance';

/**
 * Walk-around: detour the straight start→end path around inflated circular
 * obstacle halos on the side that keeps the path shorter. Obstacles whose
 * halo the direct path already clears are ignored.
 */
export function walkAroundPath(
  board: Board,
  start: Point,
  end: Point,
  width: number,
  layer: string,
  netId: number,
  clearanceMm: number,
): Point[] {
  const blocking = obstacles(board, layer, netId).filter((obstacle) => {
    const halo = obstacle.radius + width / 2 + clearanceMm;
    const nearest = obstacle.segment
      ? segmentSegmentDistance(start, end, obstacle.segment[0], obstacle.segment[1])
      : pointSegmentDistance(obstacle.center[0], obstacle.center[1], start, end);
    return nearest < halo;
  });
  if (blocking.length === 0) return routePath(start, end, '45', false);
  // Detour around the inflated bounding box of everything blocking: the
  // clearance halo made rectangular, entered/exited at its near corners.
  const pad = width / 2 + clearanceMm + 0.05;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const obstacle of blocking) {
    const points = obstacle.segment ?? [obstacle.center];
    for (const point of points) {
      minX = Math.min(minX, point[0] - obstacle.radius - pad);
      maxX = Math.max(maxX, point[0] + obstacle.radius + pad);
      minY = Math.min(minY, point[1] - obstacle.radius - pad);
      maxY = Math.max(maxY, point[1] + obstacle.radius + pad);
    }
  }
  const forward = end[0] >= start[0];
  const entryX = forward ? minX : maxX;
  const exitX = forward ? maxX : minX;
  const above: Point[] = [start, [entryX, maxY], [exitX, maxY], end];
  const below: Point[] = [start, [entryX, minY], [exitX, minY], end];
  const clear = (points: Point[]) =>
    routingCollisions(board, points, width, layer, netId, clearanceMm).length === 0;
  if (clear(above) && (!clear(below) || pathLength(above) <= pathLength(below))) return above;
  if (clear(below)) return below;
  return pathLength(above) <= pathLength(below) ? above : below;
}
