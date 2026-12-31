import type { Board } from '@dockflow/lib/pcb/board';
import { netIdFor } from '@dockflow/lib/pcb/board/net-id-for';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { newUuid } from '@dockflow/lib/pcb/schematic/new-uuid';

export { importEagleBoard } from '@dockflow/lib/pcb/import-eagle-board';
export { importEagleLibrary } from '@dockflow/lib/pcb/import-eagle-library';
export { importEagleSchematic } from '@dockflow/lib/pcb/import-eagle-schematic';
export { parseEagleRot } from '@dockflow/lib/pcb/parse-eagle-rot';

export interface ConversionReport {
  format: string;
  mapped: string[];
  approximated: string[];
  dropped: string[];
}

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
export { detectForeignFormat } from '@dockflow/lib/pcb/detect-foreign-format';
export { importAltiumProject } from '@dockflow/lib/pcb/import-altium-project';
export { importEasyEda } from '@dockflow/lib/pcb/import-easy-eda';
export { importGedaSchematic } from '@dockflow/lib/pcb/import-geda-schematic';
export { importPadsBoard } from '@dockflow/lib/pcb/import-pads-board';
export { reportText } from '@dockflow/lib/pcb/report-text';
