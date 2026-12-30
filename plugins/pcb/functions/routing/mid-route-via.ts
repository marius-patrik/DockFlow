import type { Board, Via } from '../board';
import type { BoardDesignSetup } from '../board-setup';
import { copperLayerNames } from '../copper-layer-names';
import { nextViaType } from './next-via-type';
import { placeVia } from './place-via';
import type { Point, ViaSize, ViaType } from './routing-types';

/**
 * Via placement while routing (V, slice 42): places the via at the
 * cursor, routing continues on the via's far layer; reports the next
 * type in the cycle for Shift+V. Through vias span the outer layers,
 * other types step to the adjacent copper layer toward the far side.
 */
export function midRouteVia(
  board: Board,
  at: Point,
  netId: number,
  type: ViaType,
  fromLayer: string,
  setup?: BoardDesignSetup,
  sizeOverride?: ViaSize,
): {
  board: Board;
  via: Via;
  valid: boolean;
  reason?: string;
  continueLayer: string;
  nextType: ViaType;
} {
  const copper = setup ? copperLayerNames(setup.copperLayers) : ['F.Cu', 'B.Cu'];
  const from = Math.max(0, copper.indexOf(fromLayer));
  const far =
    type === 'through'
      ? from === 0
        ? (copper[copper.length - 1] as string)
        : (copper[0] as string)
      : (copper[from === copper.length - 1 ? from - 1 : from + 1] as string);
  const placed = placeVia(board, at, netId, type, fromLayer, far, setup, sizeOverride);
  return {
    ...placed,
    continueLayer: placed.valid ? far : fromLayer,
    nextType: nextViaType(type),
  };
}
