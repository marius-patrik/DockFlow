import { type Board, netName, padLayer, padPosition } from './board';
import { pointInPolygon } from './point-in-polygon';
import type { Point } from './zones';

/** Nets a copper polygon touches (pads/tracks/vias inside it) — net ties. */
export function netTieNets(board: Board, polygon: Point[], layer: string): string[] {
  const nets = new Set<string>();
  for (const footprint of board.footprints)
    for (const pad of footprint.pads)
      if (
        (pad.type === 'thru_hole' || padLayer(footprint, pad) === layer) &&
        pointInPolygon(padPosition(footprint, pad), polygon)
      )
        nets.add(netName(board, pad.netId));
  for (const track of board.tracks)
    if (track.layer === layer && pointInPolygon(track.start, polygon))
      nets.add(netName(board, track.netId));
  for (const via of board.vias)
    if (pointInPolygon([via.x, via.y], polygon)) nets.add(netName(board, via.netId));
  return [...nets].filter(Boolean).sort();
}
