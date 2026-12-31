import type { Track } from '../board';
import { newUuid } from '../schematic';
import { dist } from './dist';
import type { Point } from './routing-types';

export function tracksFromPath(
  points: Point[],
  width: number,
  layer: string,
  netId: number,
): Track[] {
  return points
    .slice(1)
    .map((end, i) => ({
      uuid: newUuid(),
      start: points[i] as Point,
      end,
      width,
      layer,
      netId,
    }))
    .filter((track) => dist(track.start, track.end) > 1e-9);
}
