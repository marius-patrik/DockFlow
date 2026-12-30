import { type Board, padPosition } from './board';
import type { MagneticSnap } from './board-appearance';
import type { BoardDesignSetup } from './board-setup';
import { normalizeGrid } from './normalize-grid';

/** Nearest magnetic point within radius; pad > track end > graphic > origin. */
export function magneticSnap(
  board: Board,
  setup: BoardDesignSetup,
  point: [number, number],
  radiusMm = 1,
): MagneticSnap {
  const grid = normalizeGrid(setup.grid);
  const candidates: MagneticSnap[] = [];
  const add = (kind: MagneticSnap['kind'], label: string, target: [number, number]) => {
    const distanceMm = Math.hypot(target[0] - point[0], target[1] - point[1]);
    if (distanceMm <= radiusMm) candidates.push({ point: target, kind, label, distanceMm });
  };
  if (grid.magnetic.pads)
    for (const footprint of board.footprints)
      for (const pad of footprint.pads)
        add('pad', `${footprint.reference}.${pad.number}`, padPosition(footprint, pad));
  if (grid.magnetic.trackEnds)
    for (const track of board.tracks) {
      add('track-end', track.layer, track.start);
      add('track-end', track.layer, track.end);
    }
  if (grid.magnetic.graphics)
    for (const graphic of board.graphics) {
      add('graphic', graphic.layer, graphic.start);
      add('graphic', graphic.layer, graphic.end);
    }
  if (grid.magnetic.origin) {
    add('origin', 'board origin', setup.origin);
    add('origin', 'aux origin', setup.auxOrigin);
    add('origin', 'grid origin', setup.gridOrigin);
  }
  const priority = { pad: 0, 'track-end': 1, graphic: 2, origin: 3, grid: 4 } as const;
  candidates.sort((a, b) => priority[a.kind] - priority[b.kind] || a.distanceMm - b.distanceMm);
  if (candidates[0]) return candidates[0];
  const snapped: [number, number] = [
    setup.gridOrigin[0] + Math.round((point[0] - setup.gridOrigin[0]) / grid.xMm) * grid.xMm,
    setup.gridOrigin[1] + Math.round((point[1] - setup.gridOrigin[1]) / grid.yMm) * grid.yMm,
  ];
  return {
    point: snapped,
    kind: 'grid',
    label: `${grid.xMm}mm grid`,
    distanceMm: Math.hypot(snapped[0] - point[0], snapped[1] - point[1]),
  };
}
