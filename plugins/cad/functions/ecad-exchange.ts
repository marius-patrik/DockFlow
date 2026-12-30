import type { CadElectronicsLink } from '../cad-types';
import type { Board } from '../kicad/board';
import { exportIdf } from '../kicad/export-idf';
import { exportStep } from '../kicad/export-step';

/** ECAD exchange: populated-board STEP + IDF from the link snapshot. */
export function ecadExchange(link: CadElectronicsLink, board: Board | null) {
  if (!board)
    return {
      status: 'snapshot-only' as const,
      note: 'Link holds a snapshot; re-import the .kicad_pcb for STEP/IDF of the live board.',
      step: null,
      idf: null,
    };
  return {
    status: 'live-board' as const,
    note: 'STEP carries substrate + component bodies; IDF 3.0 carries outline + placement.',
    step: exportStep(board, link.name),
    idf: exportIdf(board, link.name),
  };
}
