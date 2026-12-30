import { type Board, netName, type Via } from '../board';
import type { BoardDesignSetup } from '../board-setup';
import { copperLayerNames } from '../copper-layer-names';
import { resolveNetClass } from '../resolve-net-class';
import { newUuid } from '../schematic';
import type { Point, ViaSize, ViaType } from './routing-types';
import { viaSpan } from './via-span';

export function placeVia(
  board: Board,
  at: Point,
  netId: number,
  type: ViaType,
  fromLayer: string,
  toLayer: string,
  setup?: BoardDesignSetup,
  sizeOverride?: ViaSize,
): { board: Board; via: Via; valid: boolean; reason?: string } {
  const copper = setup ? copperLayerNames(setup.copperLayers) : ['F.Cu', 'B.Cu'];
  const span = viaSpan(type, fromLayer, toLayer, copper);
  const netClass = setup ? resolveNetClass(setup, netName(board, netId)) : null;
  const via: Via = {
    uuid: newUuid(),
    x: at[0],
    y: at[1],
    size:
      type === 'microvia'
        ? 0.25
        : (sizeOverride?.diameter ?? netClass?.viaDiameter ?? board.setup.viaSize),
    drill:
      type === 'microvia'
        ? 0.1
        : (sizeOverride?.drill ?? netClass?.viaDrill ?? board.setup.viaDrill),
    layers: span.layers,
    netId,
  };
  return {
    board: span.valid ? { ...board, vias: [...board.vias, via] } : board,
    via,
    valid: span.valid,
    ...(span.reason ? { reason: span.reason } : {}),
  };
}
