import type { BoardGraphic } from '@dockflow/lib/pcb/board';
import type { Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';

export const graphicEndpoints = (graphic: BoardGraphic): Point[] => {
  switch (graphic.kind) {
    case 'line':
    case 'arc':
      return [graphic.start, graphic.end];
    case 'rect':
      return [
        graphic.start,
        [graphic.end[0], graphic.start[1]],
        graphic.end,
        [graphic.start[0], graphic.end[1]],
        graphic.start,
      ];
    case 'polygon':
      return graphic.polygon?.length ? [...graphic.polygon, graphic.polygon[0] as Point] : [];
    default:
      return [];
  }
};
