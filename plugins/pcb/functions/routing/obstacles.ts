import { type Board, padLayer, padPosition } from '../board';
import type { Obstacle } from './routing-types';

export function obstacles(board: Board, layer: string, netId: number): Obstacle[] {
  const list: Obstacle[] = [];
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (pad.netId === netId) continue;
      if (pad.type !== 'thru_hole' && padLayer(fp, pad) !== layer) continue;
      list.push({
        kind: 'pad',
        reference: `${fp.reference}.${pad.number}`,
        netId: pad.netId,
        layer,
        center: padPosition(fp, pad),
        radius: Math.max(pad.width, pad.height) / 2,
      });
    }
  }
  for (const track of board.tracks) {
    if (track.netId === netId || track.layer !== layer) continue;
    list.push({
      kind: 'track',
      reference: track.uuid,
      netId: track.netId,
      layer,
      center: [(track.start[0] + track.end[0]) / 2, (track.start[1] + track.end[1]) / 2],
      radius: track.width / 2,
      segment: [track.start, track.end],
    });
  }
  for (const via of board.vias) {
    if (via.netId === netId) continue;
    list.push({
      kind: 'via',
      reference: via.uuid,
      netId: via.netId,
      layer,
      center: [via.x, via.y],
      radius: via.size / 2,
    });
  }
  return list;
}
