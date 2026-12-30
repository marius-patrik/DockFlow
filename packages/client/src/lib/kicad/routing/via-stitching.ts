import type { Board, Via } from '../board';
import { newUuid } from '../schematic';
import { dist } from './dist';
import type { Point } from './routing-types';

/** Via stitching: grid of vias for a net inside a polygon (zone fill). */
export function viaStitching(
  board: Board,
  polygon: Point[],
  netId: number,
  spacingMm: number,
  layers: [string, string] = ['F.Cu', 'B.Cu'],
): { board: Board; vias: Via[] } {
  if (polygon.length < 3 || spacingMm <= 0) return { board, vias: [] };
  const xs = polygon.map((point) => point[0]);
  const ys = polygon.map((point) => point[1]);
  const inside = (point: Point) => {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i] as Point;
      const b = polygon[j] as Point;
      if (
        a[1] > point[1] !== b[1] > point[1] &&
        point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
      )
        result = !result;
    }
    return result;
  };
  const vias: Via[] = [];
  let row = 0;
  for (let y = Math.min(...ys) + spacingMm / 2; y < Math.max(...ys); y += spacingMm, row++) {
    const offset = row % 2 === 0 ? 0 : spacingMm / 2;
    for (let x = Math.min(...xs) + spacingMm / 2 + offset; x < Math.max(...xs); x += spacingMm) {
      if (!inside([x, y])) continue;
      if (board.vias.some((via) => dist([via.x, via.y], [x, y]) < spacingMm / 2)) continue;
      vias.push({
        uuid: newUuid(),
        x,
        y,
        size: board.setup.viaSize,
        drill: board.setup.viaDrill,
        layers,
        netId,
      });
    }
  }
  return { board: { ...board, vias: [...board.vias, ...vias] }, vias };
}
