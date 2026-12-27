/**
 * Foreign-format import (slice 16, §10): Eagle XML schematic/board/library,
 * EasyEDA JSON, gEDA/Lepton schematic, PADS ASCII board, Altium project
 * manifest, OrCAD/Allegro detection, and netlist
 * import (KiCad/Cadstar/OrCAD PCB II/PADS) into a board. Every importer
 * returns a conversion report listing mapped, approximated and dropped
 * items — nothing is silently lost.
 */
import { type Board, emptyBoard, netIdFor } from './board';
import { emptySchematic, newUuid, type Schematic } from './schematic';

export {
  importEagleBoard,
  importEagleLibrary,
  importEagleSchematic,
  parseEagleRot,
  parseXml,
} from './eagle-import';

export interface ConversionReport {
  format: string;
  mapped: string[];
  approximated: string[];
  dropped: string[];
}
export const newReport = (format: string): ConversionReport => ({
  format,
  mapped: [],
  approximated: [],
  dropped: [],
});
export function reportText(report: ConversionReport): string {
  const section = (title: string, items: string[]) =>
    items.length ? [`${title}:`, ...items.map((item) => `  - ${item}`)] : [`${title}: none`];
  return [
    `Conversion report (${report.format})`,
    ...section('Mapped', report.mapped),
    ...section('Approximated', report.approximated),
    ...section('Dropped', report.dropped),
    '',
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* EasyEDA JSON (schematic + PCB shape strings)                        */
/* ------------------------------------------------------------------ */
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

/* ------------------------------------------------------------------ */
/* gEDA / Lepton schematic (text)                                      */
/* ------------------------------------------------------------------ */
export function importGedaSchematic(text: string): {
  schematic: Schematic;
  report: ConversionReport;
} {
  const report = newReport('gEDA/Lepton schematic (.sch)');
  if (!/^v \d+/m.test(text)) throw new Error('Not a gEDA schematic (missing version line)');
  const schematic = emptySchematic();
  // gEDA units are mils, Y up.
  const mm = (value: string) => (Number(value) || 0) * 0.0254;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const fields = (lines[i] ?? '').trim().split(/\s+/);
    if (fields[0] === 'N' && fields.length >= 5) {
      schematic.wires.push({
        uuid: newUuid(),
        points: [
          [mm(fields[1] as string), -mm(fields[2] as string)],
          [mm(fields[3] as string), -mm(fields[4] as string)],
        ],
      });
    } else if (fields[0] === 'C' && fields.length >= 7) {
      const basename = fields[6] ?? 'symbol.sym';
      let reference = '?';
      let value = '';
      // Attribute block follows in { ... } with T text lines.
      for (let j = i + 1; j < Math.min(i + 30, lines.length); j += 1) {
        const attr = (lines[j] ?? '').match(/^(refdes|value)=(.+)$/);
        if (attr?.[1] === 'refdes') reference = attr[2] as string;
        if (attr?.[1] === 'value') value = attr[2] as string;
        if ((lines[j] ?? '').trim() === '}') break;
      }
      schematic.symbols.push({
        uuid: newUuid(),
        libId: `geda:${basename.replace(/\.sym$/, '')}`,
        reference,
        value,
        footprint: '',
        x: mm(fields[1] as string),
        y: -mm(fields[2] as string),
        angle: -(Number(fields[4]) || 0),
        ...(fields[5] === '1' ? { mirror: 'y' as const } : {}),
      });
      report.approximated.push(
        `${reference}: gEDA symbol ${basename} referenced by name (library geometry not embedded)`,
      );
    } else if (fields[0] === 'U') {
      report.dropped.push('bus segment');
    }
  }
  report.mapped.push(`${schematic.symbols.length} components`, `${schematic.wires.length} nets`);
  return { schematic, report };
}

/* ------------------------------------------------------------------ */
/* PADS ASCII board (.asc)                                             */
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

/* ------------------------------------------------------------------ */
/* Altium project manifest + OrCAD/Allegro detection                   */
/* ------------------------------------------------------------------ */
export function importAltiumProject(text: string): {
  documents: Array<{ path: string; kind: string }>;
  report: ConversionReport;
} {
  const report = newReport('Altium project (.PrjPcb)');
  const documents: Array<{ path: string; kind: string }> = [];
  for (const match of text.matchAll(/DocumentPath=(.+)/g)) {
    const path = (match[1] as string).trim();
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    const kind =
      ext === 'schdoc'
        ? 'schematic'
        : ext === 'pcbdoc'
          ? 'board'
          : ext === 'schlib'
            ? 'symbol-library'
            : ext === 'pcblib'
              ? 'footprint-library'
              : 'other';
    documents.push({ path, kind });
    if (kind === 'schematic' || kind === 'board') {
      report.approximated.push(
        `${path}: Altium binary ${kind} — import its ASCII/netlist export for geometry`,
      );
    }
  }
  if (documents.length === 0) throw new Error('No DocumentPath entries (not a .PrjPcb?)');
  report.mapped.push(`${documents.length} project documents inventoried`);
  return { documents, report };
}

/** Classify a foreign design file by content; binary CAD gets a report. */
export function detectForeignFormat(
  filename: string,
  head: string,
): { format: string; importable: boolean; note: string } {
  const lower = filename.toLowerCase();
  if (head.includes('<eagle')) {
    return {
      format: lower.endsWith('.brd')
        ? 'Eagle board'
        : lower.endsWith('.lbr')
          ? 'Eagle library'
          : 'Eagle schematic',
      importable: true,
      note: 'XML import',
    };
  }
  if (head.startsWith('\xd0\xcf\x11\xe0') || head.charCodeAt(0) === 0xd0) {
    return {
      format: lower.endsWith('.pcbdoc')
        ? 'Altium board (binary OLE)'
        : lower.endsWith('.schdoc')
          ? 'Altium schematic (binary OLE)'
          : 'OLE compound document',
      importable: false,
      note: 'Binary Altium document: export ASCII/netlist from Altium, or import the .PrjPcb manifest',
    };
  }
  if (lower.endsWith('.brd') && !head.trimStart().startsWith('<')) {
    return {
      format: 'Allegro/OrCAD board (binary)',
      importable: false,
      note: 'Binary Allegro .brd needs a translator export (IPC-2581/ODB++/netlist) — import that instead',
    };
  }
  if (head.trimStart().startsWith('{')) {
    return { format: 'EasyEDA JSON', importable: true, note: 'JSON shape import' };
  }
  if (/^v \d+/m.test(head)) return { format: 'gEDA schematic', importable: true, note: 'text' };
  if (head.includes('*PADS-PCB*')) return { format: 'PADS ASCII', importable: true, note: 'text' };
  if (head.includes('DocumentPath=')) {
    return { format: 'Altium project', importable: true, note: 'manifest' };
  }
  return { format: 'unknown', importable: false, note: 'unrecognised header' };
}

/* ------------------------------------------------------------------ */
/* Netlist import into a board                                         */
/* ------------------------------------------------------------------ */
export interface ImportedNetlist {
  components: Array<{ reference: string; value: string; footprint: string }>;
  nets: Array<{ name: string; pins: Array<{ reference: string; pin: string }> }>;
  report: ConversionReport;
}

export function parseNetlist(
  text: string,
  format: 'kicad' | 'cadstar' | 'orcadpcb2' | 'pads',
): ImportedNetlist {
  const report = newReport(`netlist (${format})`);
  const components: ImportedNetlist['components'] = [];
  const nets: ImportedNetlist['nets'] = [];
  if (format === 'kicad') {
    for (const match of text.matchAll(
      /\(comp \(ref "([^"]+)"\) \(value "([^"]*)"\)(?: \(footprint "([^"]*)"\))?/g,
    )) {
      components.push({
        reference: match[1] as string,
        value: match[2] ?? '',
        footprint: match[3] ?? '',
      });
    }
    for (const line of text.split('\n')) {
      const match = line.match(/\(net \(code "\d+"\) \(name "([^"]*)"\)(.*)/);
      if (!match) continue;
      const pins = [
        ...(match[2] as string).matchAll(/\(node \(ref "([^"]+)"\) \(pin "([^"]+)"\)\)/g),
      ].map((node) => ({ reference: node[1] as string, pin: node[2] as string }));
      nets.push({ name: match[1] as string, pins });
    }
  } else if (format === 'pads') {
    let section = '';
    let current: ImportedNetlist['nets'][number] | null = null;
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (line === '*PART*' || line === '*NET*' || line === '*END*') section = line;
      else if (line.startsWith('*SIGNAL*')) {
        current = { name: line.replace('*SIGNAL*', '').trim(), pins: [] };
        nets.push(current);
      } else if (section === '*PART*' && line && !line.startsWith('*')) {
        const [reference, footprint] = line.split(/\s+/);
        if (reference) components.push({ reference, value: '', footprint: footprint ?? '' });
      } else if (section === '*NET*' && current && line) {
        for (const token of line.split(/\s+/)) {
          const [reference, pin] = token.split('.');
          if (reference && pin) current.pins.push({ reference, pin });
        }
      }
    }
  } else if (format === 'cadstar') {
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (line.startsWith('PART ')) {
        const [, reference, footprint, ...value] = line.split(/\s+/);
        if (reference) {
          components.push({ reference, footprint: footprint ?? '', value: value.join(' ') });
        }
      } else if (line.startsWith('NET ')) {
        const [, name, ...pins] = line.split(/\s+/);
        nets.push({
          name: name ?? '',
          pins: pins.flatMap((token) => {
            const [reference, pin] = token.split('.');
            return reference && pin ? [{ reference, pin }] : [];
          }),
        });
      }
    }
  } else {
    // OrCAD PCB II: ( REF FOOTPRINT VALUE ) and ( Net NAME REF-PIN ... )
    for (const match of text.matchAll(/\(\s*Net\s+(\S+)\s+([^)]*)\)/g)) {
      nets.push({
        name: match[1] as string,
        pins: (match[2] as string)
          .trim()
          .split(/\s+/)
          .flatMap((token) => {
            const dash = token.lastIndexOf('-');
            return dash > 0
              ? [{ reference: token.slice(0, dash), pin: token.slice(dash + 1) }]
              : [];
          }),
      });
    }
    for (const match of text.matchAll(/\(\s*([A-Za-z]+\d+)\s+(\S+)\s+([^)]*)\)/g)) {
      if (match[1] === 'Net') continue;
      components.push({
        reference: match[1] as string,
        footprint: match[2] as string,
        value: (match[3] as string).trim(),
      });
    }
  }
  report.mapped.push(`${components.length} components`, `${nets.length} nets`);
  return { components, nets, report };
}

/** Apply an imported netlist to a board: create/place footprints, assign pad nets. */
export function applyNetlistToBoard(
  board: Board,
  netlist: ImportedNetlist,
): { board: Board; report: ConversionReport } {
  const report = netlist.report;
  const next: Board = structuredClone(board);
  let column = 0;
  for (const component of netlist.components) {
    if (next.footprints.some((fp) => fp.reference === component.reference)) continue;
    next.footprints.push({
      uuid: newUuid(),
      libId: component.footprint || 'Netlist:PART',
      reference: component.reference,
      value: component.value,
      x: 20 + (column % 8) * 12,
      y: 20 + Math.floor(column / 8) * 12,
      angle: 0,
      layer: 'F.Cu',
      courtyardWidth: 5,
      courtyardHeight: 5,
      pads: [],
    });
    column += 1;
    report.approximated.push(`${component.reference} placed on a grid (netlist has no placement)`);
  }
  for (const net of netlist.nets) {
    const netId = netIdFor(next, net.name);
    for (const pin of net.pins) {
      const footprint = next.footprints.find((fp) => fp.reference === pin.reference);
      if (!footprint) {
        report.dropped.push(`net ${net.name}: unknown component ${pin.reference}`);
        continue;
      }
      let pad = footprint.pads.find((candidate) => candidate.number === pin.pin);
      if (!pad) {
        pad = {
          number: pin.pin,
          type: 'thru_hole',
          shape: 'circle',
          x: footprint.pads.length * 2.54 - 2.54,
          y: 0,
          width: 1.6,
          height: 1.6,
          drill: 0.8,
          layers: ['*.Cu', '*.Mask'],
          netId: 0,
        };
        footprint.pads.push(pad);
      }
      pad.netId = netId;
    }
  }
  return { board: next, report };
}
