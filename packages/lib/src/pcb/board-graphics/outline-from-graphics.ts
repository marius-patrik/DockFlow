import type { Board, BoardGraphic } from '@dockflow/lib/pcb/board';
import { newUuid } from '@dockflow/lib/pcb/schematic';

/** Replace/append the outline from DXF text (Edge.Cuts entities). */
export function outlineFromGraphics(board: Board, imported: BoardGraphic[], replace = true): Board {
  const edge = imported.filter((g) => g.layer === 'Edge.Cuts');
  const source = edge.length > 0 ? edge : imported;
  if (source.length === 0) throw new Error('No outline geometry in the imported graphics');
  const outline = source.map((g) => ({ ...g, uuid: newUuid(), layer: 'Edge.Cuts' }));
  return {
    ...board,
    graphics: [
      ...(replace ? board.graphics.filter((g) => g.layer !== 'Edge.Cuts') : board.graphics),
      ...outline,
    ],
  };
}
