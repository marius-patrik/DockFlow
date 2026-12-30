import { type Board, padPosition } from '../board';
import { dist } from './dist';
import type { Point } from './routing-types';

/** Snap a route point to the nearest pad centre when snap is on. */
export function snapRoutePoint(
  board: Board,
  point: Point,
  enabled: boolean,
  radiusMm = 1.5,
): { point: Point; snappedTo?: string } {
  if (!enabled) return { point };
  let best: { point: Point; reference: string; distance: number } | null = null;
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      const centre = padPosition(fp, pad);
      const distance = dist(point, centre);
      if (distance <= radiusMm && (!best || distance < best.distance))
        best = { point: centre, reference: `${fp.reference}.${pad.number}`, distance };
    }
  }
  return best ? { point: best.point, snappedTo: best.reference } : { point };
}
