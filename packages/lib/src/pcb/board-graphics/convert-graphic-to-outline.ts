import type { Board } from '@dockflow/lib/pcb/board';

/** Convert an existing graphic into the Edge.Cuts outline. */
export function convertGraphicToOutline(board: Board, graphicUuid: string): Board {
  const graphic = board.graphics.find((candidate) => candidate.uuid === graphicUuid);
  if (!graphic) throw new Error('Graphic not found');
  if (!['line', 'arc', 'circle', 'rect', 'polygon'].includes(graphic.kind))
    throw new Error(`A ${graphic.kind} cannot become the board outline`);
  return {
    ...board,
    graphics: board.graphics.map((candidate) =>
      candidate.uuid === graphicUuid ? { ...candidate, layer: 'Edge.Cuts' } : candidate,
    ),
  };
}
