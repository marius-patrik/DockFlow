import { type Board, emptyBoard } from './board';
import type { ConversionReport } from './import-export';
import { newReport } from './new-report';
import { newUuid } from './schematic';

export function importIdf(text: string): { board: Board; report: ConversionReport } {
  const report = newReport('IDF board (.emn)');
  if (!text.includes('.BOARD_OUTLINE')) throw new Error('Not an IDF board file');
  const unitScale = /" INCH| INCH\b/.test(text.split('\n')[2] ?? '') ? 25.4 : 1;
  const board = emptyBoard();
  let section = '';
  const outlinePoints: Array<[number, number]> = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? '').trim();
    if (line.startsWith('.')) {
      section = line;
      continue;
    }
    if (section === '.BOARD_OUTLINE' && line) {
      const fields = line.split(/\s+/).map(Number);
      if (fields.length === 1 && Number.isFinite(fields[0])) {
        board.thickness = (fields[0] as number) * unitScale;
      } else if (fields.length >= 3) {
        outlinePoints.push([(fields[1] as number) * unitScale, -(fields[2] as number) * unitScale]);
      }
    } else if (section === '.PLACEMENT' && line.startsWith('"')) {
      const names = [...line.matchAll(/"([^"]*)"/g)].map((m) => m[1] as string);
      const next = (lines[i + 1] ?? '').trim().split(/\s+/);
      i += 1;
      board.footprints.push({
        uuid: newUuid(),
        libId: names[0] ?? 'IDF:PART',
        reference: names[1] ?? '?',
        value: names[2] ?? '',
        x: (Number(next[0]) || 0) * unitScale,
        y: -(Number(next[1]) || 0) * unitScale,
        angle: Number(next[4]) || 0,
        layer: next[3] === 'BOTTOM' ? 'B.Cu' : 'F.Cu',
        courtyardWidth: 5,
        courtyardHeight: 5,
        pads: [],
      });
    }
  }
  const deduped = outlinePoints.filter(
    (point, index) =>
      index === 0 ||
      point[0] !== outlinePoints[index - 1]?.[0] ||
      point[1] !== outlinePoints[index - 1]?.[1],
  );
  for (let i = 0; i + 1 < deduped.length; i += 1) {
    board.graphics.push({
      uuid: newUuid(),
      kind: 'line',
      layer: 'Edge.Cuts',
      start: deduped[i] as [number, number],
      end: deduped[i + 1] as [number, number],
      width: 0.1,
    });
  }
  report.mapped.push(
    `${deduped.length}-point board outline`,
    `${board.footprints.length} placements`,
  );
  report.approximated.push('component bodies are placement markers (pads come from the library)');
  return { board, report };
}
