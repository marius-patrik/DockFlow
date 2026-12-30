import type { Board, Via } from '../board';
import { newUuid } from '../schematic';
import { dist } from './dist';
import type { Point } from './routing-types';

/** Via shielding: rows of ground vias flanking a track at a clearance. */
export function viaShielding(
  board: Board,
  trackUuid: string,
  shieldNetId: number,
  spacingMm: number,
  offsetMm: number,
): { board: Board; vias: Via[] } {
  const track = board.tracks.find((entry) => entry.uuid === trackUuid);
  if (!track || spacingMm <= 0) return { board, vias: [] };
  const length = dist(track.start, track.end);
  const unit: Point = [
    (track.end[0] - track.start[0]) / (length || 1),
    (track.end[1] - track.start[1]) / (length || 1),
  ];
  const normal: Point = [-unit[1], unit[0]];
  const vias: Via[] = [];
  for (let along = spacingMm / 2; along < length; along += spacingMm) {
    for (const side of [1, -1]) {
      vias.push({
        uuid: newUuid(),
        x: track.start[0] + unit[0] * along + normal[0] * side * offsetMm,
        y: track.start[1] + unit[1] * along + normal[1] * side * offsetMm,
        size: board.setup.viaSize,
        drill: board.setup.viaDrill,
        layers: ['F.Cu', 'B.Cu'],
        netId: shieldNetId,
      });
    }
  }
  return { board: { ...board, vias: [...board.vias, ...vias] }, vias };
}
