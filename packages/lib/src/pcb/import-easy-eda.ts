import { type Board, emptyBoard, netIdFor } from '@dockflow/lib/pcb/board';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { emptySchematic, newUuid, type Schematic } from '@dockflow/lib/pcb/schematic';

/** EasyEDA coordinates are 10 mil units, Y down. */
const easyMm = (value: number) => value * 0.254;

export function importEasyEda(text: string): {
  schematic?: Schematic;
  board?: Board;
  report: ConversionReport;
} {
  const report = newReport('EasyEDA JSON');
  const data = JSON.parse(text) as {
    docType?: string;
    shape?: string[];
    dataStr?: { shape?: string[] };
    sch?: unknown;
    pcb?: unknown;
  };
  const shapes = data.shape ?? data.dataStr?.shape ?? [];
  if (!Array.isArray(shapes) || shapes.length === 0) {
    throw new Error('EasyEDA JSON has no shape array (expected a schematic/PCB export)');
  }
  const isPcb = data.docType === '3' || shapes.some((shape) => shape.startsWith('TRACK~'));
  if (!isPcb) {
    const schematic = emptySchematic();
    for (const shape of shapes) {
      const [kind, ...rest] = shape.split('~');
      if (kind === 'W') {
        const points = (rest[0] ?? '').split(' ').map(Number);
        const wirePoints: Array<[number, number]> = [];
        for (let i = 0; i + 1 < points.length; i += 2) {
          wirePoints.push([easyMm(points[i] as number), easyMm(points[i + 1] as number)]);
        }
        if (wirePoints.length > 1) schematic.wires.push({ uuid: newUuid(), points: wirePoints });
      } else if (kind === 'N') {
        schematic.labels.push({
          uuid: newUuid(),
          text: rest[3] ?? '',
          x: easyMm(Number(rest[0]) || 0),
          y: easyMm(Number(rest[1]) || 0),
          kind: 'label',
        });
      } else if (kind === 'J') {
        schematic.junctions.push({
          uuid: newUuid(),
          x: easyMm(Number(rest[0]) || 0),
          y: easyMm(Number(rest[1]) || 0),
        });
      } else if (kind === 'LIB') {
        report.approximated.push(
          'EasyEDA component (LIB) needs its library part; placed symbols not reconstructed',
        );
      }
    }
    report.mapped.push(
      `${schematic.wires.length} wires`,
      `${schematic.labels.length} net labels`,
      `${schematic.junctions.length} junctions`,
    );
    return { schematic, report };
  }
  const board = emptyBoard();
  for (const shape of shapes) {
    const fields = shape.split('~');
    const kind = fields[0];
    if (kind === 'TRACK') {
      const points = (fields[4] ?? '').split(' ').map(Number);
      const netId = netIdFor(board, fields[3] ?? '');
      for (let i = 0; i + 3 < points.length; i += 2) {
        board.tracks.push({
          uuid: newUuid(),
          start: [easyMm(points[i] as number), easyMm(points[i + 1] as number)],
          end: [easyMm(points[i + 2] as number), easyMm(points[i + 3] as number)],
          width: easyMm(Number(fields[1]) || 1),
          layer: fields[2] === '2' ? 'B.Cu' : 'F.Cu',
          netId,
        });
      }
    } else if (kind === 'VIA') {
      board.vias.push({
        uuid: newUuid(),
        x: easyMm(Number(fields[1]) || 0),
        y: easyMm(Number(fields[2]) || 0),
        size: easyMm(Number(fields[3]) || 2),
        drill: easyMm(Number(fields[4]) || 1),
        layers: ['F.Cu', 'B.Cu'],
        netId: netIdFor(board, fields[5] ?? ''),
      });
    } else if (kind === 'PAD') {
      report.approximated.push('loose EasyEDA PAD imported as via-sized pad marker');
      board.vias.push({
        uuid: newUuid(),
        x: easyMm(Number(fields[3]) || 0),
        y: easyMm(Number(fields[4]) || 0),
        size: easyMm(Number(fields[5]) || 2),
        drill: easyMm(Number(fields[6]) || 1),
        layers: ['F.Cu', 'B.Cu'],
        netId: netIdFor(board, fields[10] ?? ''),
      });
    } else if (kind === 'SOLIDREGION' || kind === 'COPPERAREA') {
      report.dropped.push(`${kind} region (zone refill geometry not reconstructed)`);
    }
  }
  report.mapped.push(`${board.tracks.length} tracks`, `${board.vias.length} vias`);
  return { board, report };
}
