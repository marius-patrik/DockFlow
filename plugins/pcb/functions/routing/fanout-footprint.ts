import { type Board, padLayer, padPosition, type Track, type Via } from '../board';
import { newUuid } from '../schematic';
import type { Point } from './routing-types';

/**
 * BGA/QFN escape fanout: each pad of the footprint gets a stub outward from
 * the package centre (45° dog-bone) ending in a via, ready to route away.
 */
export function fanoutFootprint(
  board: Board,
  footprintUuid: string,
  options: {
    stubMm?: number | undefined;
    toLayer?: string | undefined;
    widthMm?: number | undefined;
  } = {},
): { board: Board; tracks: Track[]; vias: Via[] } {
  const fp = board.footprints.find((entry) => entry.uuid === footprintUuid);
  if (!fp) return { board, tracks: [], vias: [] };
  const stub = options.stubMm ?? 0.8;
  const tracks: Track[] = [];
  const vias: Via[] = [];
  for (const pad of fp.pads) {
    if (pad.netId === 0) continue;
    const at = padPosition(fp, pad);
    const away: Point = [at[0] - fp.x, at[1] - fp.y];
    const norm = Math.hypot(away[0], away[1]);
    const unit: Point = norm < 1e-6 ? [1, 0] : [away[0] / norm, away[1] / norm];
    // Snap escape direction to the nearest 45° for dog-bone geometry.
    const angle = Math.round(Math.atan2(unit[1], unit[0]) / (Math.PI / 4)) * (Math.PI / 4);
    const escapePoint: Point = [at[0] + Math.cos(angle) * stub, at[1] + Math.sin(angle) * stub];
    tracks.push({
      uuid: newUuid(),
      start: at,
      end: escapePoint,
      width: options.widthMm ?? board.setup.trackWidth,
      layer: padLayer(fp, pad),
      netId: pad.netId,
    });
    vias.push({
      uuid: newUuid(),
      x: escapePoint[0],
      y: escapePoint[1],
      size: board.setup.viaSize,
      drill: board.setup.viaDrill,
      layers: [padLayer(fp, pad), options.toLayer ?? (fp.layer === 'B.Cu' ? 'F.Cu' : 'B.Cu')],
      netId: pad.netId,
    });
  }
  return {
    board: { ...board, tracks: [...board.tracks, ...tracks], vias: [...board.vias, ...vias] },
    tracks,
    vias,
  };
}
