import { type Board, emptyBoard, netIdFor } from '@dockflow/lib/pcb/board';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { newUuid } from '@dockflow/lib/pcb/schematic';

/* ------------------------------------------------------------------ */
export function importPadsBoard(text: string): { board: Board; report: ConversionReport } {
  const report = newReport('PADS ASCII board (.asc)');
  if (!text.includes('*PADS-PCB*') && !text.includes('*PART*')) {
    throw new Error('Not a PADS ASCII file (missing *PADS-PCB* header)');
  }
  const board = emptyBoard();
  const unitScale = /\*UNITS\* METRIC/.test(text) ? 1 : 0.0254; // default mils
  let section = '';
  let currentNet = 0;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? '').trim();
    if (line.startsWith('*') && line.endsWith('*')) {
      section = line;
      continue;
    }
    if (section === '*PART*' && line) {
      const [reference, footprint] = line.split(/\s+/);
      if (reference) {
        board.footprints.push({
          uuid: newUuid(),
          libId: `PADS:${footprint ?? 'PART'}`,
          reference,
          value: '',
          x: 0,
          y: 0,
          angle: 0,
          layer: 'F.Cu',
          courtyardWidth: 5,
          courtyardHeight: 5,
          pads: [],
        });
      }
    } else if (line.startsWith('*SIGNAL*')) {
      currentNet = netIdFor(board, line.replace('*SIGNAL*', '').trim());
    } else if (section === '*NET*' && line && !line.startsWith('*')) {
      for (const token of line.split(/\s+/)) {
        const [reference, pin] = token.split('.');
        const footprint = board.footprints.find((fp) => fp.reference === reference);
        if (footprint && pin && !footprint.pads.some((pad) => pad.number === pin)) {
          footprint.pads.push({
            number: pin,
            type: 'thru_hole',
            shape: 'circle',
            x: footprint.pads.length * 2.54,
            y: 0,
            width: 1.6,
            height: 1.6,
            drill: 0.8,
            layers: ['*.Cu', '*.Mask'],
            netId: currentNet,
          });
        }
      }
    } else if (section === '*ROUTE*' && /^[-.\d]/.test(line)) {
      const fields = line.split(/\s+/).map(Number);
      if (fields.length >= 4 && fields.every(Number.isFinite)) {
        board.tracks.push({
          uuid: newUuid(),
          start: [(fields[0] as number) * unitScale, -(fields[1] as number) * unitScale],
          end: [(fields[2] as number) * unitScale, -(fields[3] as number) * unitScale],
          width: 0.25,
          layer: 'F.Cu',
          netId: currentNet,
        });
      }
    }
  }
  report.approximated.push('part placement/pad geometry synthesised (PADS ASCII netlist subset)');
  report.mapped.push(
    `${board.footprints.length} parts`,
    `${board.nets.length - 1} nets`,
    `${board.tracks.length} route segments`,
  );
  return { board, report };
}
