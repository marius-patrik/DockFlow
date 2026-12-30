import type { CadElectronicsLink } from '../cad-types';
import type { Point } from './electronics';
import { polygonArea } from './polygon-area';
import { polygonBounds } from './polygon-bounds';

/**
 * Pull mechanical outline changes back to the board: Edge.Cuts
 * graphics for the new outline plus a diff report vs the synced one.
 */
export function pullOutlineToBoard(link: CadElectronicsLink, previousOutline: Point[]) {
  const graphics = link.outline.map(([x, y], i) => {
    const [nx, ny] = link.outline[(i + 1) % link.outline.length]!;
    return {
      uuid: `edge-${i}`,
      kind: 'line' as const,
      layer: 'Edge.Cuts',
      start: [x, y] as Point,
      end: [nx, ny] as Point,
      width: 0.1,
    };
  });
  const oldBounds = polygonBounds(previousOutline);
  const newBounds = polygonBounds(link.outline);
  return {
    graphics,
    report: {
      oldAreaMm2: Math.abs(polygonArea(previousOutline)),
      newAreaMm2: Math.abs(polygonArea(link.outline)),
      widthDeltaMm: newBounds.max[0] - newBounds.min[0] - (oldBounds.max[0] - oldBounds.min[0]),
      heightDeltaMm: newBounds.max[1] - newBounds.min[1] - (oldBounds.max[1] - oldBounds.min[1]),
      vertices: link.outline.length,
    },
  };
}
