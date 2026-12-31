import type { Board, FootprintInstance, Pad } from '@dockflow/lib/pcb/board';
import { emptyBoard } from '@dockflow/lib/pcb/board/empty-board';
import { netIdFor } from '@dockflow/lib/pcb/board/net-id-for';
import { kid } from '@dockflow/lib/pcb/eagle-import-kid';
import { kids } from '@dockflow/lib/pcb/eagle-import-kids';
import { num } from '@dockflow/lib/pcb/eagle-import-num';
import { parseEagleLibraries } from '@dockflow/lib/pcb/eagle-import-parse-eagle-libraries';
import type { FootprintDef } from '@dockflow/lib/pcb/footprint-file';
import type { ConversionReport } from '@dockflow/lib/pcb/import-export';
import { newReport } from '@dockflow/lib/pcb/new-report';
import { parseEagleRot } from '@dockflow/lib/pcb/parse-eagle-rot';
import { parseXml } from '@dockflow/lib/pcb/parse-xml';
import { newUuid } from '@dockflow/lib/pcb/schematic/new-uuid';
import type { PinElectricalType, SymbolDef } from '@dockflow/lib/pcb/symbol-library';

/* ------------------------------------------------------------------ */
export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

export const EAGLE_PIN_LENGTH: Record<string, number> = {
  point: 0,
  short: 2.54,
  middle: 5.08,
  long: 7.62,
};

export const EAGLE_PIN_TYPE: Record<string, PinElectricalType> = {
  in: 'input',
  out: 'output',
  io: 'bidirectional',
  oc: 'open_collector',
  hiz: 'tri_state',
  pas: 'passive',
  pwr: 'power_in',
  sup: 'power_out',
  nc: 'no_connect',
};

export interface EagleLibrary {
  symbols: Map<string, SymbolDef>;
  footprints: Map<string, FootprintDef>;
  /** deviceset name → gate name → symbol libId, and device → package + connects */
  devicesets: Map<
    string,
    {
      prefix: string;
      gates: Map<string, { symbol: string; x: number; y: number }>;
      devices: Map<
        string,
        { packageName: string; connects: Array<{ gate: string; pin: string; pad: string }> }
      >;
    }
  >;
}

export const EAGLE_BOARD_LAYERS: Record<number, string> = {
  1: 'F.Cu',
  2: 'In1.Cu',
  15: 'In2.Cu',
  16: 'B.Cu',
  20: 'Edge.Cuts',
  21: 'F.SilkS',
  22: 'B.SilkS',
  25: 'F.SilkS',
  26: 'B.SilkS',
  27: 'F.SilkS',
  28: 'B.SilkS',
  29: 'F.Mask',
  30: 'B.Mask',
  31: 'F.Paste',
  32: 'B.Paste',
  39: 'F.CrtYd',
  40: 'B.CrtYd',
  51: 'F.Fab',
  52: 'B.Fab',
};

/** Eagle `.brd` board (XML) → Dockflow board. */
export function importEagleBoard(text: string): { board: Board; report: ConversionReport } {
  const report = newReport('Eagle board (.brd)');
  const root = parseXml(text);
  const boardNode = kid(kid(root, 'drawing') ?? root, 'board');
  if (!boardNode) throw new Error('Not an Eagle board (no <board> element)');
  const libraries = parseEagleLibraries(kid(boardNode, 'libraries'), report);
  const board = emptyBoard();
  const elements = new Map<string, FootprintInstance>();
  for (const element of kids(kid(boardNode, 'elements'), 'element')) {
    const library = libraries.get(element.attrs.library ?? '');
    const def = library?.footprints.get(element.attrs.package ?? '');
    if (!def) {
      report.dropped.push(
        `${element.attrs.name}: package ${element.attrs.package} not in embedded libraries`,
      );
      continue;
    }
    const { angle, mirror } = parseEagleRot(element.attrs.rot);
    const footprint: FootprintInstance = {
      uuid: newUuid(),
      libId: def.name,
      reference: element.attrs.name ?? '?',
      value: element.attrs.value ?? '',
      x: num(element, 'x'),
      y: -num(element, 'y'),
      angle: mirror ? angle : -angle,
      layer: mirror ? 'B.Cu' : 'F.Cu',
      courtyardWidth: def.courtyard?.width ?? 2,
      courtyardHeight: def.courtyard?.height ?? 2,
      pads: def.pads.map(
        (pad): Pad => ({
          number: pad.number,
          type: pad.type === 'thru_hole' ? 'thru_hole' : 'smd',
          shape:
            pad.shape === 'circle'
              ? 'circle'
              : pad.shape === 'oval'
                ? 'oval'
                : pad.shape === 'roundrect'
                  ? 'roundrect'
                  : 'rect',
          x: pad.x,
          y: pad.y,
          width: pad.width,
          height: pad.height,
          ...(pad.drill ? { drill: pad.drill } : {}),
          layers: pad.layers,
          netId: 0,
        }),
      ),
    };
    elements.set(footprint.reference, footprint);
    board.footprints.push(footprint);
  }
  for (const wire of kids(kid(boardNode, 'plain'), 'wire')) {
    const layer = EAGLE_BOARD_LAYERS[num(wire, 'layer')];
    if (!layer) {
      report.dropped.push(`plain wire on Eagle layer ${wire.attrs.layer}`);
      continue;
    }
    board.graphics.push({
      uuid: newUuid(),
      kind: 'line',
      layer,
      start: [num(wire, 'x1'), -num(wire, 'y1')],
      end: [num(wire, 'x2'), -num(wire, 'y2')],
      width: num(wire, 'width', 0.1),
    });
  }
  for (const textNode of kids(kid(boardNode, 'plain'), 'text')) {
    const layer = EAGLE_BOARD_LAYERS[num(textNode, 'layer')] ?? 'F.SilkS';
    board.graphics.push({
      uuid: newUuid(),
      kind: 'text',
      layer,
      start: [num(textNode, 'x'), -num(textNode, 'y')],
      end: [num(textNode, 'x'), -num(textNode, 'y')],
      width: 0.15,
      text: textNode.text.trim(),
    });
  }
  for (const signal of kids(kid(boardNode, 'signals'), 'signal')) {
    const netId = netIdFor(board, signal.attrs.name ?? '');
    for (const contact of kids(signal, 'contactref')) {
      const footprint = elements.get(contact.attrs.element ?? '');
      const pad = footprint?.pads.find((candidate) => candidate.number === contact.attrs.pad);
      if (pad) pad.netId = netId;
      else report.dropped.push(`contact ${contact.attrs.element}.${contact.attrs.pad}`);
    }
    for (const wire of kids(signal, 'wire')) {
      const layer = EAGLE_BOARD_LAYERS[num(wire, 'layer')];
      if (!layer?.endsWith('.Cu')) continue;
      board.tracks.push({
        uuid: newUuid(),
        start: [num(wire, 'x1'), -num(wire, 'y1')],
        end: [num(wire, 'x2'), -num(wire, 'y2')],
        width: num(wire, 'width', 0.25),
        layer,
        netId,
      });
    }
    for (const via of kids(signal, 'via')) {
      const drill = num(via, 'drill', 0.3);
      board.vias.push({
        uuid: newUuid(),
        x: num(via, 'x'),
        y: -num(via, 'y'),
        size: num(via, 'diameter') || drill + 0.3,
        drill,
        layers: ['F.Cu', 'B.Cu'],
        netId,
      });
    }
    for (const polygon of kids(signal, 'polygon')) {
      const layer = EAGLE_BOARD_LAYERS[num(polygon, 'layer')];
      if (!layer?.endsWith('.Cu')) continue;
      board.zones.push({
        uuid: newUuid(),
        netId,
        layer,
        priority: 0,
        clearance: num(polygon, 'isolate', 0.2),
        polygon: kids(polygon, 'vertex').map(
          (vertex) => [num(vertex, 'x'), -num(vertex, 'y')] as [number, number],
        ),
      });
      report.approximated.push(
        `polygon pour on ${signal.attrs.name} imported as zone outline (refill to recompute)`,
      );
    }
  }
  report.mapped.push(
    `${board.footprints.length} footprints`,
    `${board.tracks.length} tracks`,
    `${board.vias.length} vias`,
    `${board.zones.length} zones`,
    `${board.graphics.length} graphics`,
    `${board.nets.length - 1} nets`,
  );
  return { board, report };
}
