import type { BoardGraphic } from '@dockflow/lib/pcb/board';
import { arcPoints } from '@dockflow/lib/pcb/board-graphics/arc-points';
import type { Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';
import { graphicEndpoints } from '@dockflow/lib/pcb/board-graphics/graphic-endpoints';

export const graphicLength = (graphic: BoardGraphic): number => {
  if (graphic.kind === 'circle')
    return (
      2 * Math.PI * Math.hypot(graphic.end[0] - graphic.start[0], graphic.end[1] - graphic.start[1])
    );
  const points = graphic.kind === 'arc' ? arcPoints(graphic, 64) : graphicEndpoints(graphic);
  return points.reduce(
    (sum, p, i) =>
      i === 0
        ? sum
        : sum + Math.hypot(p[0] - (points[i - 1] as Point)[0], p[1] - (points[i - 1] as Point)[1]),
    0,
  );
};
