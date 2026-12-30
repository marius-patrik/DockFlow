import { type Board, netName, type Via } from '../board';
import type { BoardDesignSetup } from '../board-setup';
import { resolveNetClass } from '../resolve-net-class';
import { newUuid } from '../schematic';
import type { DiffPairRoute } from './diff-pair-types';
import { offsetPath } from './offset-path';
import { pathLength } from './path-length';
import { routePath } from './route-path';
import type { CornerMode, Point } from './routing-types';
import { tracksFromPath } from './tracks-from-path';

export function routeDiffPair(
  board: Board,
  start: Point,
  end: Point,
  options: {
    positiveNetId: number;
    negativeNetId: number;
    layer: string;
    setup: BoardDesignSetup;
    cornerMode?: CornerMode | undefined;
    viaAt?: Point | undefined;
    toLayer?: string | undefined;
  },
): DiffPairRoute {
  const netClass = resolveNetClass(options.setup, netName(board, options.positiveNetId));
  const widthMm = netClass.diffPairWidth;
  const gapMm = netClass.diffPairGap;
  const pitch = widthMm + gapMm;
  const centre = routePath(start, end, options.cornerMode ?? '45', false);
  const positivePoints = offsetPath(centre, pitch / 2);
  const negativePoints = offsetPath(centre, -pitch / 2);
  const vias: Via[] = [];
  if (options.viaAt && options.toLayer) {
    for (const [points, netId] of [
      [positivePoints, options.positiveNetId],
      [negativePoints, options.negativeNetId],
    ] as Array<[Point[], number]>) {
      const at = offsetPath([options.viaAt], 0)[0] as Point;
      const side = points === positivePoints ? pitch / 2 : -pitch / 2;
      const direction: Point = [end[0] - start[0], end[1] - start[1]];
      const norm = Math.hypot(direction[0], direction[1]) || 1;
      vias.push({
        uuid: newUuid(),
        x: at[0] + (-direction[1] / norm) * side,
        y: at[1] + (direction[0] / norm) * side,
        size: netClass.viaDiameter,
        drill: netClass.viaDrill,
        layers: [options.layer, options.toLayer],
        netId,
      });
    }
  }
  const positive = tracksFromPath(positivePoints, widthMm, options.layer, options.positiveNetId);
  const negative = tracksFromPath(negativePoints, widthMm, options.layer, options.negativeNetId);
  const positiveLengthMm = pathLength(positivePoints);
  const negativeLengthMm = pathLength(negativePoints);
  return {
    positive,
    negative,
    vias,
    widthMm,
    gapMm,
    positiveLengthMm,
    negativeLengthMm,
    skewMm: Math.abs(positiveLengthMm - negativeLengthMm),
  };
}
