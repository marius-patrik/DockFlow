import type { Board } from '@dockflow/lib/pcb/board';
import type { Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';
import { normalizeGraphic } from '@dockflow/lib/pcb/board-graphics/normalize-graphic';

/** Outline from a footprint courtyard (rotated rectangle polygon). */
export function outlineFromFootprint(board: Board, footprintUuid: string): Board {
  const fp = board.footprints.find((candidate) => candidate.uuid === footprintUuid);
  if (!fp) throw new Error('Footprint not found');
  const angle = (fp.angle * Math.PI) / 180;
  const corners: Point[] = [
    [-fp.courtyardWidth / 2, -fp.courtyardHeight / 2],
    [fp.courtyardWidth / 2, -fp.courtyardHeight / 2],
    [fp.courtyardWidth / 2, fp.courtyardHeight / 2],
    [-fp.courtyardWidth / 2, fp.courtyardHeight / 2],
  ].map(([x, y]) => [
    fp.x + (x as number) * Math.cos(angle) - (y as number) * Math.sin(angle),
    fp.y + (x as number) * Math.sin(angle) + (y as number) * Math.cos(angle),
  ]);
  return {
    ...board,
    graphics: [
      ...board.graphics.filter((g) => g.layer !== 'Edge.Cuts'),
      normalizeGraphic({
        kind: 'polygon',
        layer: 'Edge.Cuts',
        polygon: corners,
        start: corners[0],
        end: corners[1],
        width: 0.1,
      }),
    ],
  };
}
