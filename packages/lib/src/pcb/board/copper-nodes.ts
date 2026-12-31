import type { Board, CopperNode } from '@dockflow/lib/pcb/board/board-types';
import { padLayer } from '@dockflow/lib/pcb/board/pad-layer';
import { padPosition } from '@dockflow/lib/pcb/board/pad-position';

export function copperNodes(board: Board): CopperNode[] {
  const nodes: CopperNode[] = [];
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (!pad.netId) continue;
      const [x, y] = padPosition(fp, pad);
      nodes.push({
        key: `pad:${fp.reference}.${pad.number}`,
        netId: pad.netId,
        x,
        y,
        layer: padLayer(fp, pad),
        ref: `${fp.reference}.${pad.number}`,
      });
      if (pad.type === 'thru_hole')
        nodes.push({
          key: `padB:${fp.reference}.${pad.number}`,
          netId: pad.netId,
          x,
          y,
          layer: 'B.Cu',
          ref: `${fp.reference}.${pad.number}`,
        });
    }
  }
  board.tracks.forEach((track, i) => {
    nodes.push({
      key: `track${i}a`,
      netId: track.netId,
      x: track.start[0],
      y: track.start[1],
      layer: track.layer,
    });
    nodes.push({
      key: `track${i}b`,
      netId: track.netId,
      x: track.end[0],
      y: track.end[1],
      layer: track.layer,
    });
  });
  board.vias.forEach((via, i) => {
    for (const layer of via.layers)
      nodes.push({ key: `via${i}:${layer}`, netId: via.netId, x: via.x, y: via.y, layer });
  });
  return nodes;
}
