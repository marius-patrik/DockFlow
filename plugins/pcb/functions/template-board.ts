import { type Board, emptyBoard } from './board';
import type { ProjectTemplate } from './project-templates';
import { newUuid } from './schematic';

/** Board document for a template: outline rectangle + stackup + rules. */
export function templateBoard(template: ProjectTemplate): Board {
  const board = emptyBoard();
  board.thickness = template.board.thicknessMm;
  board.setup = {
    clearance: template.board.clearanceMm,
    trackWidth: template.board.trackWidthMm,
    viaSize: template.board.viaSizeMm,
    viaDrill: template.board.viaDrillMm,
  };
  if (template.board.copperLayers === 4) {
    board.layers = [
      { id: 0, name: 'F.Cu', type: 'signal' },
      { id: 4, name: 'In1.Cu', type: 'power' },
      { id: 6, name: 'In2.Cu', type: 'power' },
      { id: 2, name: 'B.Cu', type: 'signal' },
      ...board.layers.filter((layer) => layer.name !== 'F.Cu' && layer.name !== 'B.Cu'),
    ];
  }
  board.graphics.push({
    uuid: newUuid(),
    kind: 'rect',
    layer: 'Edge.Cuts',
    start: [0, 0],
    end: [template.board.widthMm, template.board.heightMm],
    width: 0.1,
  });
  return board;
}
